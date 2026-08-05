"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";

const schema = z.object({
  entries: z.array(
    z.object({
      key: z.string().min(1),
      /** Ayarlar tipsiz JSON; boş girdi null olarak saklanır */
      value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
    }),
  ),
});

export type ActionResult = { ok: true } | { ok: false; error: string };

export async function saveSettings(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const parsed = schema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Geçersiz değer." };

  await prisma.$transaction(
    parsed.data.entries.map((entry) =>
      prisma.setting.update({
        where: { key: entry.key },
        data: { value: entry.value as never },
      }),
    ),
  );

  revalidatePath("/yonetim/ayarlar");
  return { ok: true };
}

// ---------------------------------------------------------- banka hesapları

const optionalText = z
  .string()
  .transform((value) => value.trim())
  .transform((value) => (value.length === 0 ? null : value));

const bankSchema = z.object({
  id: z.string().optional(),
  bankName: z.string().min(2, "Banka adı girin."),
  branch: optionalText,
  accountHolder: z.string().min(2, "Hesap sahibi girin."),
  iban: z
    .string()
    .transform((value) => value.replace(/\s+/g, "").toUpperCase())
    .refine((value) => /^TR\d{24}$/.test(value), "IBAN 'TR' ile başlamalı ve 26 karakter olmalı."),
  currency: z.string().min(3),
  isActive: z.coerce.boolean(),
  sortOrder: z.coerce.number().int(),
});

export async function saveBankAccount(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const parsed = bankSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Bilgileri kontrol edin." };
  }

  const { id, ...data } = parsed.data;
  if (id) await prisma.bankAccount.update({ where: { id }, data });
  else await prisma.bankAccount.create({ data });

  revalidatePath("/yonetim/ayarlar");
  return { ok: true };
}

export async function deleteBankAccount(id: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  await prisma.bankAccount.delete({ where: { id } });
  revalidatePath("/yonetim/ayarlar");
  return { ok: true };
}

// ------------------------------------------------------------ kargo kuralları

const shippingSchema = z.object({
  id: z.string().optional(),
  label: z.string().min(2, "Kural adı girin."),
  minSubtotal: z.coerce.number().min(0),
  maxSubtotal: z.union([z.coerce.number().min(0), z.null()]),
  fee: z.coerce.number().min(0),
  isActive: z.coerce.boolean(),
  sortOrder: z.coerce.number().int(),
});

export async function saveShippingRate(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const parsed = shippingSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Bilgileri kontrol edin." };
  }

  const { id, ...data } = parsed.data;
  if (data.maxSubtotal !== null && data.maxSubtotal < data.minSubtotal) {
    return { ok: false, error: "Üst sınır alt sınırdan küçük olamaz." };
  }

  if (id) await prisma.shippingRate.update({ where: { id }, data });
  else await prisma.shippingRate.create({ data });

  revalidatePath("/yonetim/ayarlar");
  return { ok: true };
}

export async function deleteShippingRate(id: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  await prisma.shippingRate.delete({ where: { id } });
  revalidatePath("/yonetim/ayarlar");
  return { ok: true };
}
