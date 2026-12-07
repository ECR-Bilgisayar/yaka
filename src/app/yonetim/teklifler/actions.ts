"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { sendMail } from "@/lib/mail";
import { QuoteStatus } from "@/generated/prisma/enums";

export type ActionResult = { ok: true } | { ok: false; error: string };

function refresh() {
  revalidatePath("/yonetim/teklifler");
  revalidatePath("/yonetim");
}

const updateSchema = z.object({
  quoteId: z.string().min(1),
  status: z.enum(QuoteStatus),
  adminNote: z.string().max(10_000),
});

export async function updateQuote(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const parsed = updateSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Geçersiz istek." };

  await prisma.quoteRequest.update({
    where: { id: parsed.data.quoteId },
    data: { status: parsed.data.status, adminNote: parsed.data.adminNote.trim() || null },
  });

  refresh();
  return { ok: true };
}

const offerSchema = z.object({
  quoteId: z.string().min(1),
  message: z.string().trim().min(20, "Teklif metnini yazın.").max(10_000),
});

/**
 * Teklifi müşteriye e-postayla gönderir. Ayrı bir teklif tablosu yok:
 * gönderilen metin tarihiyle iç notun başına eklenir, durum "Teklif verildi"
 * olur. Böylece kime ne fiyat verildiği talebin üstünde kalır.
 */
export async function sendQuoteOffer(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const parsed = offerSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Geçersiz istek." };
  }

  const quote = await prisma.quoteRequest.findUnique({ where: { id: parsed.data.quoteId } });
  if (!quote) return { ok: false, error: "Talep bulunamadı." };

  const registered = await prisma.user.count({ where: { email: quote.email.toLowerCase() } });

  const sent = await sendMail({
    to: quote.email,
    subject: "Fiyat teklifimiz",
    paragraphs: [
      `Merhaba ${quote.name},`,
      ...parsed.data.message
        .split(/\n\s*\n/)
        .map((block) => block.trim())
        .filter(Boolean),
      registered
        ? "Siparişinizi hesabınızdan verebilir ya da bu e-postayı yanıtlayarak bize ulaşabilirsiniz."
        : "Sipariş vermek için sitemizde ücretsiz hesap açabilir ya da bu e-postayı yanıtlayarak bize ulaşabilirsiniz.",
    ],
    action: registered
      ? { label: "Sipariş ver", href: "/" }
      : { label: "Hesap aç", href: "/kayit" },
  });

  if (!sent) {
    return {
      ok: false,
      error: "E-posta gönderilemedi. SMTP ayarlarını kontrol edin ya da teklifi elle iletin.",
    };
  }

  const stamp = new Date().toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" });
  const log = `— ${stamp} · ${admin.name ?? admin.email} teklif e-postası gönderdi:\n${parsed.data.message}`;

  await prisma.quoteRequest.update({
    where: { id: quote.id },
    data: {
      status: quote.status === "WON" ? "WON" : "QUOTED",
      adminNote: quote.adminNote ? `${log}\n\n${quote.adminNote}` : log,
    },
  });

  refresh();
  return { ok: true };
}
