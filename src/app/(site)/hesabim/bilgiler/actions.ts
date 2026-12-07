"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getCurrentUser, hashPassword, signOut } from "@/lib/auth";
import { sendAdminMail, sendMail } from "@/lib/mail";
import { closeAccount } from "@/lib/account-data";
import { hit, tooManyMessage } from "@/lib/rate-limit";
import { isValidTaxNumber } from "@/lib/order-requirements";
import { consumePasswordResetTokens } from "@/lib/password-reset";

export type ActionResult = { ok: true; message: string } | { ok: false; error: string };

const companySchema = z.object({
  companyName: z.string().trim().min(2, "Firma ünvanını yazın.").max(200),
  taxOffice: z.string().trim().min(2, "Vergi dairesini yazın.").max(100),
  taxNumber: z
    .string()
    .transform((value) => value.replace(/\s/g, ""))
    .refine(isValidTaxNumber, "Vergi numarası 10, TC kimlik numarası 11 haneli olmalı."),
  isEInvoice: z.boolean(),
});

const profileSchema = z.discriminatedUnion("accountType", [
  z.object({
    accountType: z.literal("INDIVIDUAL"),
    name: z.string().trim().min(2, "Ad soyad girin.").max(120),
    phone: z.string().trim().min(10, "Telefon numarası girin.").max(30),
  }),
  z.object({
    accountType: z.literal("CORPORATE"),
    name: z.string().trim().min(2, "Ad soyad girin.").max(120),
    phone: z.string().trim().min(10, "Telefon numarası girin.").max(30),
    company: companySchema,
  }),
]);

/**
 * Müşterinin kendi bilgileri. Firma bilgileri yeni siparişlerde kullanılır;
 * geçmiş siparişlerin fatura bilgileri sipariş anında dondurulduğu için
 * değişmez. E-posta giriş kimliği olduğu için buradan değiştirilmez.
 * Cari / indirim gibi yönetici alanlarına dokunulmaz.
 */
export async function updateProfile(payload: unknown): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Oturumunuz kapanmış, yeniden giriş yapın." };

  const parsed = profileSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Bilgileri kontrol edin." };
  }
  const data = parsed.data;

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { name: data.name, phone: data.phone, accountType: data.accountType },
    });
    if (data.accountType === "CORPORATE") {
      await tx.companyProfile.upsert({
        where: { userId: user.id },
        create: { userId: user.id, ...data.company },
        update: data.company,
      });
    }
    // Bireysele geçişte firma profili silinmez: geri dönülürse bilgiler hazır,
    // geçmiş kayıtlarla da tutarlı kalır
  });

  revalidatePath("/hesabim", "layout");
  return { ok: true, message: "Bilgileriniz kaydedildi." };
}

const passwordSchema = z
  .object({
    current: z.string().min(1, "Mevcut şifrenizi girin."),
    next: z.string().min(8, "Yeni şifre en az 8 karakter olmalı."),
    repeat: z.string(),
  })
  .refine((data) => data.next === data.repeat, {
    message: "Yeni şifreler eşleşmiyor.",
    path: ["repeat"],
  });

export async function changePassword(payload: unknown): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Oturumunuz kapanmış, yeniden giriş yapın." };

  const limited = await hit("changePassword", user.id);
  if (!limited.ok) return { ok: false, error: tooManyMessage(limited.retryAfterSeconds) };

  const parsed = passwordSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Bilgileri kontrol edin." };
  }

  const record = await prisma.user.findUnique({
    where: { id: user.id },
    select: { email: true, name: true, passwordHash: true },
  });
  if (!record?.passwordHash || !(await bcrypt.compare(parsed.data.current, record.passwordHash))) {
    return { ok: false, error: "Mevcut şifre hatalı." };
  }
  if (parsed.data.current === parsed.data.next) {
    return { ok: false, error: "Yeni şifre mevcut şifreyle aynı olamaz." };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(parsed.data.next) },
  });
  // Bekleyen "şifremi unuttum" bağlantıları artık geçersiz
  await consumePasswordResetTokens(record.email);

  // Güvenlik bildirimi: değişikliği yapan kendisi değilse haberi olsun
  after(() =>
    sendMail({
      to: record.email,
      subject: "Şifreniz değiştirildi",
      paragraphs: [
        `Merhaba ${record.name},`,
        "Hesabınızın şifresi az önce değiştirildi.",
        "Bu değişikliği siz yapmadıysanız hemen “Şifremi unuttum” ile yeni şifre belirleyin ve bize ulaşın.",
      ],
      action: { label: "Şifremi unuttum", href: "/sifremi-unuttum" },
    }),
  );

  return { ok: true, message: "Şifreniz değiştirildi." };
}

// ------------------------------------------------------------ hesap kapatma

const closeSchema = z.object({
  password: z.string().optional(),
  confirmed: z.literal(true, { message: "Hesabınızı kapatmak istediğinizi onaylayın." }),
});

/**
 * KVKK: hesabı kapatır (bkz. src/lib/account-data.ts). Başarılıysa oturum
 * kapatılıp bilgi sayfasına yönlendirilir; buradan dönen yalnızca hatadır.
 */
export async function closeAccountAction(payload: unknown): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Oturumunuz kapanmış, yeniden giriş yapın." };
  if (user.role === "ADMIN") {
    return { ok: false, error: "Yönetici hesabı buradan kapatılamaz." };
  }

  const limited = await hit("accountData", user.id);
  if (!limited.ok) return { ok: false, error: tooManyMessage(limited.retryAfterSeconds) };

  const parsed = closeSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Bilgileri kontrol edin." };
  }

  const record = await prisma.user.findUnique({
    where: { id: user.id },
    select: { passwordHash: true },
  });
  if (
    record?.passwordHash &&
    !(await bcrypt.compare(parsed.data.password ?? "", record.passwordHash))
  ) {
    return { ok: false, error: "Şifre hatalı." };
  }

  const result = await closeAccount(user.id);
  if (!result.ok) {
    return {
      ok: false,
      error:
        result.reason === "open_orders"
          ? `Devam eden siparişiniz var (${result.openOrders!.join(", ")}). Siparişiniz teslim edildikten sonra hesabınızı kapatabilirsiniz; acele ediyorsanız bize yazın.`
          : "Hesap bulunamadı.",
    };
  }

  after(async () => {
    await sendMail({
      to: result.formerEmail,
      subject: "Hesabınız kapatıldı",
      paragraphs: [
        `Merhaba ${result.formerName},`,
        "Talebiniz üzerine hesabınızı kapattık. Ad, telefon, adres, firma bilgileriniz ve siparişe bağlı olmayan dosyalarınız silindi; bu e-posta adresiyle artık giriş yapılamaz.",
        "Verdiğiniz siparişlerin kayıtları (fatura ve teslimat bilgileriyle) vergi ve ticaret mevzuatındaki saklama süreleri boyunca saklanır, başka bir amaçla kullanılmaz.",
        "Bu talebi siz yapmadıysanız hemen bu e-postayı yanıtlayın.",
      ],
    });
    await sendAdminMail({
      subject: "Müşteri hesabını kapattı",
      paragraphs: [
        `${result.formerName} (${result.formerEmail}) hesabını kapattı. Kişisel veriler sitede silindi/anonimleştirildi; siparişler duruyor.`,
        "Bu kişinin verileri başka sistemlerde de varsa (muhasebe dışı listeler, e-posta listeleri vb.) oradan da silinmesi gerekir. Fatura ve muhasebe kayıtları yasal süre boyunca saklanır.",
      ],
    });
  });

  await signOut({ redirectTo: "/hesap-kapatildi" });
  return { ok: true, message: "" };
}
