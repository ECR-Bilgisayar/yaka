"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { AccountType, UserRole } from "@/generated/prisma/enums";

export type ActionResult = { ok: true } | { ok: false; error: string };

const schema = z.object({
  id: z.string().min(1),
  name: z.string().min(2, "Ad girin."),
  phone: z
    .string()
    .transform((value) => value.trim())
    .transform((value) => (value.length === 0 ? null : value)),
  accountType: z.enum(AccountType),
  role: z.enum(UserRole),
  isTrusted: z.coerce.boolean(),
  /** Kademe fiyatın üstüne uygulanan indirim; boş = indirim yok */
  discountRate: z.union([z.coerce.number().min(0).max(100), z.null()]),
});

export async function updateCustomer(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Bilgileri kontrol edin." };
  }

  const { id, ...data } = parsed.data;

  // Son yöneticinin yetkisi düşürülürse panele kimse giremez
  if (data.role !== "ADMIN") {
    const target = await prisma.user.findUnique({ where: { id }, select: { role: true } });
    if (target?.role === "ADMIN") {
      const adminCount = await prisma.user.count({ where: { role: "ADMIN" } });
      if (adminCount <= 1) {
        return { ok: false, error: "Son yöneticinin yetkisi kaldırılamaz." };
      }
    }
  }

  await prisma.user.update({ where: { id }, data });

  revalidatePath("/yonetim/musteriler");
  return { ok: true };
}
