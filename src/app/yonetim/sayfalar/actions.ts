"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { RESERVED_SLUGS, SLUG_PATTERN, textToFaqs } from "@/lib/landing";
import { ProductKind } from "@/generated/prisma/enums";

export type ActionResult = { ok: true; id: string } | { ok: false; error: string };

const schema = z.object({
  id: z.string().optional(),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(SLUG_PATTERN, "Adres küçük harf, rakam ve tire içermeli (örn. yaka-ipi-fiyatlari).")
    .max(80)
    .refine((slug) => !RESERVED_SLUGS.includes(slug), "Bu adres sitenin kendi sayfalarından biri."),
  title: z.string().trim().min(10, "Başlık en az 10 karakter olmalı.").max(120),
  description: z.string().trim().min(50, "Açıklama en az 50 karakter olmalı.").max(320),
  heading: z.string().trim().min(5, "Sayfa başlığını (H1) yazın.").max(140),
  intro: z.string().trim().min(20, "Giriş paragrafını yazın.").max(1500),
  body: z.string().max(30_000),
  productKind: z.union([z.enum(ProductKind), z.literal("")]),
  showPriceTable: z.boolean(),
  faqsText: z.string().max(20_000),
  isActive: z.boolean(),
  sortOrder: z.coerce.number().int().min(0).max(9999),
});

function refresh(slug: string, previousSlug?: string) {
  revalidatePath("/yonetim/sayfalar");
  revalidatePath(`/${slug}`);
  if (previousSlug && previousSlug !== slug) revalidatePath(`/${previousSlug}`);
  revalidatePath("/sitemap.xml");
  revalidatePath("/", "layout");
}

export async function saveLandingPage(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Bilgileri kontrol edin." };
  }
  const { id, faqsText, productKind, ...data } = parsed.data;

  const faqs = textToFaqs(faqsText);
  if (faqs.some((faq) => !faq.answer)) {
    return { ok: false, error: "Her sorunun altında “C:” ile başlayan bir cevap olmalı." };
  }

  // Aynı adreste yasal sayfa ya da başka açılış sayfası olmasın
  const [sitePage, other] = await Promise.all([
    prisma.sitePage.findUnique({ where: { slug: data.slug }, select: { id: true } }),
    prisma.landingPage.findUnique({ where: { slug: data.slug }, select: { id: true } }),
  ]);
  if (sitePage) return { ok: false, error: "Bu adres bir yasal/bilgi sayfasında kullanılıyor." };
  if (other && other.id !== id) return { ok: false, error: "Bu adreste başka bir sayfa var." };

  const values = { ...data, productKind: productKind || null, faqs };

  if (id) {
    const previous = await prisma.landingPage.findUnique({ where: { id }, select: { slug: true } });
    if (!previous) return { ok: false, error: "Sayfa bulunamadı." };
    await prisma.landingPage.update({ where: { id }, data: values });
    refresh(data.slug, previous.slug);
    return { ok: true, id };
  }

  const created = await prisma.landingPage.create({ data: values, select: { id: true } });
  refresh(data.slug);
  return { ok: true, id: created.id };
}

export async function deleteLandingPage(id: string): Promise<{ ok: boolean; error?: string }> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const page = await prisma.landingPage.delete({ where: { id }, select: { slug: true } });
  refresh(page.slug);
  return { ok: true };
}
