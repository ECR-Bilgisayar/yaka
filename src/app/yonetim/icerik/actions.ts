"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { RESERVED_SLUGS } from "@/lib/landing";
import { requireAdmin } from "@/lib/auth";
import { UploadKind } from "@/generated/prisma/enums";

export type ActionResult = { ok: true } | { ok: false; error: string };

function revalidateContent() {
  revalidatePath("/yonetim/icerik");
  revalidatePath("/");
}

const optionalText = z
  .string()
  .transform((value) => value.trim())
  .transform((value) => (value.length === 0 ? null : value));

// ----------------------------------------------------------------------- SSS

const faqSchema = z.object({
  id: z.string().optional(),
  question: z.string().min(4, "Soru girin."),
  answer: z.string().min(4, "Cevap girin."),
  category: optionalText,
  isActive: z.coerce.boolean(),
  sortOrder: z.coerce.number().int(),
});

export async function saveFaq(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const parsed = faqSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Bilgileri kontrol edin." };
  }

  const { id, ...data } = parsed.data;
  if (id) await prisma.faq.update({ where: { id }, data });
  else await prisma.faq.create({ data });

  revalidateContent();
  return { ok: true };
}

export async function deleteFaq(id: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  await prisma.faq.delete({ where: { id } });
  revalidateContent();
  return { ok: true };
}

// -------------------------------------------------------------- yasal sayfalar

const pageSchema = z.object({
  id: z.string().optional(),
  slug: z
    .string()
    .min(2, "Adres girin.")
    .regex(/^[a-z0-9-]+$/, "Adres sadece küçük harf, rakam ve tire içerebilir."),
  title: z.string().min(2, "Başlık girin."),
  content: z.string(),
  isActive: z.coerce.boolean(),
  description: z
    .string()
    .trim()
    .max(300, "Açıklama en fazla 300 karakter.")
    .nullish()
    .transform((value) => value || null),
  group: z.enum(["CORPORATE", "HELP", "LEGAL"]).default("LEGAL"),
  sortOrder: z.coerce.number().int().default(0),
  showInMenu: z.coerce.boolean().default(false),
});

export async function saveSitePage(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const parsed = pageSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Bilgileri kontrol edin." };
  }

  const { id, ...data } = parsed.data;

  // İçeriği boş sayfa yayınlanamaz — sitede boş yasal metin göstermek riskli
  if (data.isActive && data.content.trim().length === 0) {
    return { ok: false, error: "İçeriği boş bir sayfa yayınlanamaz." };
  }

  if (RESERVED_SLUGS.includes(data.slug)) {
    return { ok: false, error: "Bu adres sitenin kendi sayfalarından birine ait." };
  }
  const [clash, landing] = await Promise.all([
    prisma.sitePage.findUnique({ where: { slug: data.slug }, select: { id: true } }),
    prisma.landingPage.findUnique({ where: { slug: data.slug }, select: { id: true } }),
  ]);
  if ((clash && clash.id !== id) || landing) {
    return { ok: false, error: "Bu adres başka bir sayfada kullanılıyor." };
  }

  if (id) await prisma.sitePage.update({ where: { id }, data });
  else await prisma.sitePage.create({ data });

  revalidateContent();
  revalidatePath(`/${data.slug}`);
  return { ok: true };
}

export async function deleteSitePage(id: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  await prisma.sitePage.delete({ where: { id } });
  revalidateContent();
  return { ok: true };
}

// --------------------------------------------------------- indirilebilir dosya

const fileSchema = z.object({
  id: z.string().optional(),
  kind: z.enum(UploadKind),
  title: z.string().min(2, "Başlık girin."),
  description: optionalText,
  fileUrl: z.string().min(1, "Önce dosyayı yükleyin."),
  fileFormat: z.string().min(1, "Dosya biçimi girin."),
  sizeLabel: optionalText,
  previewUrl: optionalText,
  isActive: z.coerce.boolean(),
  sortOrder: z.coerce.number().int(),
});

export async function saveDownloadableFile(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const parsed = fileSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Bilgileri kontrol edin." };
  }

  const { id, ...data } = parsed.data;
  if (id) await prisma.downloadableFile.update({ where: { id }, data });
  else await prisma.downloadableFile.create({ data });

  revalidateContent();
  return { ok: true };
}

export async function deleteDownloadableFile(id: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  await prisma.downloadableFile.delete({ where: { id } });
  revalidateContent();
  return { ok: true };
}
