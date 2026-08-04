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
