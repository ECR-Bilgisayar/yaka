"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { NEXT_STATUSES } from "@/lib/order-status";
import { notifyOrderStatusChanged } from "@/lib/notifications";
import { OrderStatus } from "@/generated/prisma/enums";

const schema = z.object({
  orderId: z.string().min(1),
  status: z.enum(OrderStatus),
  note: z.string().max(1000).optional(),
  /** Not müşteri panelinde de görünsün mü */
  isPublic: z.boolean().default(true),
});

export type ActionResult = { ok: true } | { ok: false; error: string };

export async function updateOrderStatus(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const parsed = schema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Geçersiz istek." };

  const { orderId, status, note, isPublic } = parsed.data;

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { status: true },
  });
  if (!order) return { ok: false, error: "Sipariş bulunamadı." };

  // Durum akışını serbest bırakmıyoruz; yanlış sıradaki geçiş üretimi karıştırır
  if (!NEXT_STATUSES[order.status].includes(status)) {
    return {
      ok: false,
      error: "Bu sipariş mevcut durumundan seçilen duruma geçirilemez.",
    };
  }

  await prisma.$transaction([
    prisma.order.update({
      where: { id: orderId },
      data: {
        status,
        ...(status === "DELIVERED" ? { deliveredAt: new Date() } : {}),
        ...(status === "PAYMENT_RECEIVED"
          ? { paidAt: new Date(), paymentStatus: "PAID" as const }
          : {}),
      },
    }),
    prisma.orderEvent.create({
      data: { orderId, status, note: note || null, isPublic, actorId: admin.id },
    }),
  ]);

  revalidatePath(`/yonetim/siparisler/${orderId}`);
  revalidatePath("/yonetim/siparisler");
  revalidatePath("/yonetim");

  // Müşteriye görünür geçişlerde e-posta; iç notlu geçişler sessiz kalır
  if (isPublic) {
    after(() => notifyOrderStatusChanged(orderId, status, note || null));
  }

  return { ok: true };
}

const noteSchema = z.object({
  orderId: z.string().min(1),
  adminNote: z.string().max(4000),
});

export async function saveAdminNote(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const parsed = noteSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Geçersiz istek." };

  await prisma.order.update({
    where: { id: parsed.data.orderId },
    data: { adminNote: parsed.data.adminNote || null },
  });

  revalidatePath(`/yonetim/siparisler/${parsed.data.orderId}`);
  return { ok: true };
}
