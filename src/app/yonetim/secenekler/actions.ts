"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { OptionInputType } from "@/generated/prisma/enums";

export type ActionResult = { ok: true } | { ok: false; error: string };

function revalidateAll() {
  revalidatePath("/yonetim/secenekler");
  revalidatePath("/yonetim/fiyatlar");
  revalidatePath("/yonetim/urunler");
}

// ------------------------------------------------------------------ gruplar

const optionSchema = z.object({
  id: z.string().optional(),
  code: z
    .string()
    .min(2, "Kod girin.")
    .regex(/^[a-z0-9_]+$/, "Kod sadece küçük harf, rakam ve alt çizgi içerebilir."),
  label: z.string().min(2, "Görünen ad girin."),
  inputType: z.enum(OptionInputType),
  helpText: z
    .string()
    .transform((value) => value.trim())
    .transform((value) => (value.length === 0 ? null : value)),
  sortOrder: z.coerce.number().int(),
});

export async function saveOption(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const parsed = optionSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Bilgileri kontrol edin." };
  }

  const { id, ...data } = parsed.data;

  const clash = await prisma.option.findUnique({
    where: { code: data.code },
    select: { id: true },
  });
  if (clash && clash.id !== id) {
    return { ok: false, error: "Bu kod başka bir seçenek grubunda kullanılıyor." };
  }

  if (id) {
    await prisma.option.update({ where: { id }, data });
  } else {
    await prisma.option.create({ data });
  }

  revalidateAll();
  return { ok: true };
}

export async function deleteOption(optionId: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const productCount = await prisma.productOption.count({ where: { optionId } });
  if (productCount > 0) {
    return {
      ok: false,
      error: `Bu grup ${productCount} üründe kullanılıyor. Önce ürünlerden kaldırın.`,
    };
  }

  await prisma.option.delete({ where: { id: optionId } });
  revalidateAll();
  return { ok: true };
}

// ------------------------------------------------------------------ değerler

const valueSchema = z.object({
  id: z.string().optional(),
  optionId: z.string().min(1),
  code: z
    .string()
    .min(1, "Kod girin.")
    .regex(/^[a-z0-9_]+$/, "Kod sadece küçük harf, rakam ve alt çizgi içerebilir."),
  label: z.string().min(1, "Görünen ad girin."),
  unitPriceDelta: z.coerce.number(),
  setupFee: z.coerce.number().min(0),
  isDefault: z.coerce.boolean(),
  isActive: z.coerce.boolean(),
  sortOrder: z.coerce.number().int(),
});

export async function saveOptionValue(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const parsed = valueSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Bilgileri kontrol edin." };
  }

  const { id, optionId, isDefault, ...rest } = parsed.data;

  const clash = await prisma.optionValue.findUnique({
    where: { optionId_code: { optionId, code: rest.code } },
    select: { id: true },
  });
  if (clash && clash.id !== id) {
    return { ok: false, error: "Bu kod bu grupta zaten var." };
  }

  if (id) {
    await prisma.optionValue.update({ where: { id }, data: { ...rest, isDefault } });
  } else {
    await prisma.optionValue.create({ data: { ...rest, optionId, isDefault } });
  }

  // Tek seçimli grupta yalnız bir varsayılan olabilir
  if (isDefault) {
    const option = await prisma.option.findUnique({
      where: { id: optionId },
      select: { inputType: true },
    });
    if (option?.inputType !== "MULTI") {
      await prisma.optionValue.updateMany({
        where: { optionId, code: { not: rest.code } },
        data: { isDefault: false },
      });
    }
  }

  revalidateAll();
  return { ok: true };
}

export async function deleteOptionValue(valueId: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  await prisma.optionValue.delete({ where: { id: valueId } });
  revalidateAll();
  return { ok: true };
}
