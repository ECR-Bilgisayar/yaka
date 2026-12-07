"use server";

import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { signIn, signOut, hashPassword, TooManyAttempts } from "@/lib/auth";
import { clientIp, hit, tooManyMessage } from "@/lib/rate-limit";
import { isLikelyBot } from "@/lib/bot-trap";
import { sendMail } from "@/lib/mail";
import {
  PASSWORD_RESET_TTL_MINUTES,
  checkPasswordResetToken,
  consumePasswordResetTokens,
  createPasswordResetToken,
} from "@/lib/password-reset";

export type FormState = { error?: string; success?: string };

/**
 * signIn başarılı olduğunda Next.js bir yönlendirme hatası fırlatır.
 * Bunu yutarsak kullanıcı giriş yapar ama sayfada kalır — yeniden fırlatmak şart.
 */
function isRedirectError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof (error as { digest?: unknown }).digest === "string" &&
    (error as { digest: string }).digest.startsWith("NEXT_REDIRECT")
  );
}

const loginSchema = z.object({
  email: z.email("Geçerli bir e-posta girin."),
  password: z.string().min(1, "Şifrenizi girin."),
  redirectTo: z.string().optional(),
});

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    redirectTo: formData.get("redirectTo") || undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Bilgileri kontrol edin." };
  }

  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: parsed.data.redirectTo ?? "/hesabim",
    });
    return {};
  } catch (error) {
    if (isRedirectError(error)) throw error;
    if (error instanceof AuthError) {
      if (
        error instanceof TooManyAttempts ||
        (error as { code?: string }).code === "cok_fazla_deneme"
      ) {
        return {
          error: "Çok fazla giriş denemesi yapıldı. Lütfen 15 dakika sonra tekrar deneyin.",
        };
      }
      return { error: "E-posta veya şifre hatalı." };
    }
    throw error;
  }
}

const registerSchema = z
  .object({
    name: z.string().min(2, "Ad soyad girin."),
    email: z.email("Geçerli bir e-posta girin."),
    phone: z.string().min(10, "Telefon numarası girin."),
    password: z.string().min(8, "Şifre en az 8 karakter olmalı."),
    passwordRepeat: z.string(),
    accountType: z.enum(["INDIVIDUAL", "CORPORATE"]),
    companyName: z.string().optional(),
    taxOffice: z.string().optional(),
    taxNumber: z.string().optional(),
  })
  .refine((data) => data.password === data.passwordRepeat, {
    message: "Şifreler eşleşmiyor.",
    path: ["passwordRepeat"],
  })
  .refine(
    (data) =>
      data.accountType !== "CORPORATE" ||
      Boolean(data.companyName && data.taxOffice && data.taxNumber),
    {
      message: "Kurumsal hesap için firma ünvanı, vergi dairesi ve vergi numarası zorunlu.",
      path: ["companyName"],
    },
  );

export async function registerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  // Bot tuzağı: sahte hesap açılmasın. Genel bir hata yeterli — gerçek
  // kullanıcı bu yola düşmez (gizli alanı doldurmaz, 2 sn'den hızlı göndermez).
  if (isLikelyBot(formData)) return { error: "Kayıt tamamlanamadı. Lütfen tekrar deneyin." };
  const limited = await hit("register", await clientIp());
  if (!limited.ok) return { error: tooManyMessage(limited.retryAfterSeconds) };

  const parsed = registerSchema.safeParse(Object.fromEntries(formData));

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Bilgileri kontrol edin." };
  }

  const data = parsed.data;
  const email = data.email.toLowerCase();

  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existing) {
    return { error: "Bu e-posta ile zaten bir hesap var. Giriş yapmayı deneyin." };
  }

  const created = await prisma.user.create({
    data: {
      email,
      name: data.name,
      phone: data.phone,
      accountType: data.accountType,
      passwordHash: await hashPassword(data.password),
      ...(data.accountType === "CORPORATE"
        ? {
            company: {
              create: {
                companyName: data.companyName!,
                taxOffice: data.taxOffice!,
                taxNumber: data.taxNumber!,
              },
            },
          }
        : {}),
    },
  });

  // Hoş geldin e-postası yanıt gönderildikten sonra; gönderilemezse kayıt yine tamamlanır
  after(() =>
    sendMail({
      to: created.email,
      subject: "Hesabınız açıldı",
      paragraphs: [
        `Merhaba ${created.name},`,
        "Hesabınız oluşturuldu. Tasarımınızı yükleyip siparişinizi verebilir, siparişlerinizin durumunu hesabınızdan takip edebilirsiniz.",
        "Önceki siparişlerinizi tek tıkla tekrarlamak için “Aynı siparişi tekrarla” butonunu kullanabilirsiniz.",
      ],
      action: { label: "Hesabıma git", href: "/hesabim" },
    }),
  );

  try {
    await signIn("credentials", {
      email,
      password: data.password,
      // ?hosgeldin=1 kayıt olayını analitiğe bildirmek için
      redirectTo: "/hesabim?hosgeldin=1",
    });
    return {};
  } catch (error) {
    if (isRedirectError(error)) throw error;
    // Hesap açıldı ama otomatik giriş olmadıysa kullanıcıyı giriş sayfasına yönlendir
    return { success: "Hesabınız oluşturuldu. Giriş yapabilirsiniz." };
  }
}

// ------------------------------------------------------------ şifre sıfırlama

const forgotSchema = z.object({ email: z.email("Geçerli bir e-posta girin.") });

/**
 * Hesap olsun olmasın aynı yanıt döner — formdan hangi adreslerin kayıtlı
 * olduğu öğrenilemesin.
 */
export async function forgotPasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = forgotSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Geçerli bir e-posta girin." };
  }

  const email = parsed.data.email.toLowerCase();
  const done: FormState = {
    success:
      "Bu adrese kayıtlı bir hesap varsa şifre yenileme bağlantısı gönderdik. Gelen kutunuzu (ve gereksiz klasörünü) kontrol edin.",
  };

  // Bota aynı yanıt; gerçek kişiye e-posta bombardımanı yapılmasın
  if (isLikelyBot(formData)) return done;
  const limited = await hit("forgotPassword", await clientIp());
  if (!limited.ok) return { error: tooManyMessage(limited.retryAfterSeconds) };

  const user = await prisma.user.findUnique({
    where: { email },
    select: { name: true, email: true },
  });
  if (!user) return done;

  const token = await createPasswordResetToken(email);
  if (!token) return done; // az önce gönderildi

  const link = `/sifre-yenile?e=${encodeURIComponent(email)}&t=${encodeURIComponent(token)}`;
  await sendMail({
    to: user.email,
    subject: "Şifre yenileme",
    paragraphs: [
      `Merhaba ${user.name},`,
      "Hesabınız için şifre yenileme talebi aldık. Yeni şifrenizi belirlemek için aşağıdaki butona tıklayın.",
      `Bağlantı ${PASSWORD_RESET_TTL_MINUTES} dakika geçerlidir ve bir kez kullanılabilir. Bu talebi siz yapmadıysanız bu e-postayı yok sayabilirsiniz; şifreniz değişmez.`,
    ],
    action: { label: "Yeni şifre belirle", href: link },
  });

  return done;
}

const resetSchema = z
  .object({
    email: z.email(),
    token: z.string().min(10),
    password: z.string().min(8, "Şifre en az 8 karakter olmalı."),
    passwordRepeat: z.string(),
  })
  .refine((data) => data.password === data.passwordRepeat, {
    message: "Şifreler eşleşmiyor.",
    path: ["passwordRepeat"],
  });

export async function resetPasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const limited = await hit("resetPassword", await clientIp());
  if (!limited.ok) return { error: tooManyMessage(limited.retryAfterSeconds) };

  const parsed = resetSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Bilgileri kontrol edin." };
  }

  const email = await checkPasswordResetToken(parsed.data.email, parsed.data.token);
  if (!email) {
    return {
      error: "Bağlantının süresi dolmuş ya da daha önce kullanılmış. Yeni bir bağlantı isteyin.",
    };
  }

  await prisma.user.update({
    where: { email },
    data: { passwordHash: await hashPassword(parsed.data.password) },
  });
  await consumePasswordResetTokens(email);

  redirect("/giris?sifre=yenilendi");
}

export async function logoutAction() {
  await signOut({ redirectTo: "/" });
}
