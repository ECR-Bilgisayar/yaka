"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export type ActionResult = { ok: true } | { ok: false; error: string };

/**
 * Aynı siparişi tekrarla.
 *
 * Kurumsal müşteri için en değerli buton: geçmiş siparişin kalemleri, seçenekleri
 * ve tasarım dosyalarıyla sepete kopyalanır. Fiyat kopyalanmaz — sepet her zaman
 * güncel fiyatı veritabanından hesaplar, eski tutar taşınmaz.
 */
export async function reorder(orderId: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { items: { include: { product: { select: { isActive: true } } } } },
  });

  if (!order || order.userId !== user.id) {
    return { ok: false, error: "Sipariş bulunamadı." };
  }

  const available = order.items.filter((item) => item.product.isActive);
  if (available.length === 0) {
    return { ok: false, error: "Bu siparişteki ürünler artık satışta değil." };
  }

  const cart = await prisma.cart.upsert({
    where: { userId: user.id },
    update: {},
    create: { userId: user.id },
    select: { id: true },
  });

  await prisma.cartItem.createMany({
    data: available.map((item) => ({
      cartId: cart.id,
      productId: item.productId,
      quantity: item.quantity,
      selectedOptions: item.selectedOptions as never,
      designUploadId: item.designUploadId,
      customerNote: null,
    })),
  });

  revalidatePath("/sepet");

  const skipped = order.items.length - available.length;
  if (skipped > 0) {
    return {
      ok: false,
      error: `${skipped} kalem artık satışta olmadığı için eklenemedi, diğerleri sepete eklendi.`,
    };
  }

  return { ok: true };
}

const addressSchema = z.object({
  id: z.string().optional(),
  kind: z.enum(["SHIPPING", "BILLING"]),
  title: z.string().min(2, "Adres başlığı girin."),
  recipient: z.string().min(2, "Alıcı adı girin."),
  phone: z.string().min(10, "Telefon girin."),
  city: z.string().min(2, "İl girin."),
  district: z.string().min(2, "İlçe girin."),
  line: z.string().min(10, "Açık adres girin."),
  postCode: z
    .string()
    .max(10)
    .transform((value) => value.trim())
    .transform((value) => (value.length === 0 ? null : value)),
  isDefault: z.coerce.boolean(),
});

export async function saveAddress(payload: unknown): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const parsed = addressSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Bilgileri kontrol edin." };
  }

  const { id, ...data } = parsed.data;

  if (id) {
    const existing = await prisma.address.findUnique({
      where: { id },
      select: { userId: true },
    });
    if (!existing || existing.userId !== user.id) {
      return { ok: false, error: "Adres bulunamadı." };
    }
    await prisma.address.update({ where: { id }, data });
  } else {
    await prisma.address.create({ data: { ...data, userId: user.id } });
  }

  // Aynı türde tek varsayılan kalsın
  if (data.isDefault) {
    await prisma.address.updateMany({
      where: { userId: user.id, kind: data.kind, ...(id ? { id: { not: id } } : {}) },
      data: { isDefault: false },
    });
  }

  revalidatePath("/hesabim/adresler");
  return { ok: true };
}

export async function deleteAddress(addressId: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const address = await prisma.address.findUnique({
    where: { id: addressId },
    select: { userId: true },
  });
  if (!address || address.userId !== user.id) {
    return { ok: false, error: "Adres bulunamadı." };
  }

  await prisma.address.delete({ where: { id: addressId } });

  revalidatePath("/hesabim/adresler");
  return { ok: true };
}
