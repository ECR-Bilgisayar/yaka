"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";

export type ActionResult = { ok: true } | { ok: false; error: string };

const addSchema = z.object({
  productId: z.string().min(1),
  quantity: z.coerce.number().int().min(1),
  /** Yalnızca kodlar saklanır; fiyat sunucuda yeniden hesaplanır */
  options: z.array(
    z.object({
      optionCode: z.string().min(1),
      optionLabel: z.string(),
      valueCode: z.string().min(1),
      valueLabel: z.string(),
    }),
  ),
  designUploadId: z.string().nullable().optional(),
  customerNote: z
    .string()
    .max(1000)
    .transform((value) => value.trim())
    .transform((value) => (value.length === 0 ? null : value))
    .optional(),
});

export async function addToCart(payload: unknown): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Sepete eklemek için giriş yapmanız gerekiyor." };

  const parsed = addSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Seçimler okunamadı, sayfayı yenileyin." };

  const { productId, quantity, options, designUploadId, customerNote } = parsed.data;

  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: { isActive: true, minQuantity: true },
  });
  if (!product?.isActive) return { ok: false, error: "Bu ürün şu anda satışta değil." };
  if (quantity < product.minQuantity) {
    return { ok: false, error: `En az ${product.minQuantity} adet sipariş verilebilir.` };
  }

  // Yüklenen tasarımın gerçekten bu kullanıcıya ait olduğunu doğrula
  if (designUploadId) {
    const upload = await prisma.upload.findUnique({
      where: { id: designUploadId },
      select: { uploadedById: true },
    });
    if (!upload || upload.uploadedById !== user.id) {
      return { ok: false, error: "Tasarım dosyası bulunamadı, yeniden yükleyin." };
    }
  }

  const cart = await prisma.cart.upsert({
    where: { userId: user.id },
    update: {},
    create: { userId: user.id },
    select: { id: true },
  });

  await prisma.cartItem.create({
    data: {
      cartId: cart.id,
      productId,
      quantity,
      selectedOptions: options,
      designUploadId: designUploadId ?? null,
      customerNote: customerNote ?? null,
    },
  });

  revalidatePath("/sepet");
  return { ok: true };
}

const quantitySchema = z.object({
  itemId: z.string().min(1),
  quantity: z.coerce.number().int().min(1),
});

export async function updateCartItemQuantity(payload: unknown): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const parsed = quantitySchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Adet geçersiz." };

  const item = await prisma.cartItem.findUnique({
    where: { id: parsed.data.itemId },
    select: { cart: { select: { userId: true } }, product: { select: { minQuantity: true } } },
  });

  if (!item || item.cart.userId !== user.id) {
    return { ok: false, error: "Kalem bulunamadı." };
  }
  if (parsed.data.quantity < item.product.minQuantity) {
    return { ok: false, error: `En az ${item.product.minQuantity} adet olabilir.` };
  }

  await prisma.cartItem.update({
    where: { id: parsed.data.itemId },
    data: { quantity: parsed.data.quantity },
  });

  revalidatePath("/sepet");
  return { ok: true };
}

export async function removeCartItem(itemId: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Oturum bulunamadı." };

  const item = await prisma.cartItem.findUnique({
    where: { id: itemId },
    select: { cart: { select: { userId: true } } },
  });

  if (!item || item.cart.userId !== user.id) {
    return { ok: false, error: "Kalem bulunamadı." };
  }

  await prisma.cartItem.delete({ where: { id: itemId } });

  revalidatePath("/sepet");
  return { ok: true };
}
