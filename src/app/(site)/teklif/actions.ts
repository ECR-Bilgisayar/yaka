"use server";

import { after } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { notifyQuoteRequested } from "@/lib/notifications";
import { clientIp, hit, tooManyMessage } from "@/lib/rate-limit";
import { isLikelyBot } from "@/lib/bot-trap";

export type QuoteFormState = { error?: string; success?: string };

const schema = z.object({
  name: z.string().min(2, "Ad soyad girin."),
  companyName: z
    .string()
    .transform((value) => value.trim())
    .transform((value) => (value.length === 0 ? null : value)),
  email: z.email("Geçerli bir e-posta girin."),
  phone: z.string().min(10, "Telefon numarası girin."),
  quantity: z.union([z.coerce.number().int().min(1), z.null()]),
  message: z
    .string()
    .max(2000)
    .transform((value) => value.trim())
    .transform((value) => (value.length === 0 ? null : value)),
});

export async function submitQuote(
  _prev: QuoteFormState,
  formData: FormData,
): Promise<QuoteFormState> {
  const done: QuoteFormState = {
    success: "Talebiniz bize ulaştı. En kısa sürede fiyat teklifiyle size dönüş yapacağız.",
  };
  // Bota başarılı görünür ama hiçbir şey kaydedilmez, e-posta gitmez
  if (isLikelyBot(formData)) return done;
  const limited = await hit("quote", await clientIp());
  if (!limited.ok) return { error: tooManyMessage(limited.retryAfterSeconds) };

  const quantityRaw = formData.get("quantity");

  const parsed = schema.safeParse({
    name: formData.get("name"),
    companyName: formData.get("companyName") ?? "",
    email: formData.get("email"),
    phone: formData.get("phone"),
    quantity: typeof quantityRaw === "string" && quantityRaw.trim() ? quantityRaw : null,
    message: formData.get("message") ?? "",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Bilgileri kontrol edin." };
  }

  const quote = await prisma.quoteRequest.create({ data: parsed.data, select: { id: true } });
  after(() => notifyQuoteRequested(quote.id));

  return done;
}
