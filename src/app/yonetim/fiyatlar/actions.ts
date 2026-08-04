"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";

const priceSchema = z.object({
  tiers: z.array(
    z.object({
      id: z.string(),
      unitPrice: z.number().min(0),
      requiresQuote: z.boolean(),
    }),
  ),
  optionValues: z.array(
    z.object({
      id: z.string(),
      unitPriceDelta: z.number(),
      setupFee: z.number().min(0),
    }),
  ),
});

export type SavePricesResult = { ok: true; updated: number } | { ok: false; error: string };

export async function savePrices(payload: unknown): Promise<SavePricesResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Bu işlem için yönetici yetkisi gerekiyor." };

  const parsed = priceSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: "Girilen değerler geçersiz. Tutarları kontrol edin." };
  }

  const { tiers, optionValues } = parsed.data;

  await prisma.$transaction([
    ...tiers.map((tier) =>
      prisma.priceTier.update({
        where: { id: tier.id },
        data: {
          unitPrice: tier.unitPrice,
          // Tutar girilmemiş kademede site fiyat gösteremez; teklif formuna düşer
          requiresQuote: tier.unitPrice === 0 ? true : tier.requiresQuote,
        },
      }),
    ),
    ...optionValues.map((value) =>
      prisma.optionValue.update({
        where: { id: value.id },
        data: {
          unitPriceDelta: value.unitPriceDelta,
          setupFee: value.setupFee,
        },
      }),
    ),
  ]);

  revalidatePath("/yonetim/fiyatlar");
  revalidatePath("/yonetim");

  return { ok: true, updated: tiers.length + optionValues.length };
}
