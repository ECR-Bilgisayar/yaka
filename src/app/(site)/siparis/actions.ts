"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { getPricedCart } from "@/lib/cart";
import { generateOrderNumber } from "@/lib/order-number";
import { toLira } from "@/lib/money";
import { loadSettings, readBoolean } from "@/lib/settings";
import { notifyOrderPlaced } from "@/lib/notifications";
import { acceptTerms } from "@/lib/terms";
import { attributeOrderToReminder } from "@/lib/cart-reminders";

export type CheckoutState = { error?: string; orderNumber?: string };

const addressSchema = z.object({
  title: z.string().max(60).optional(),
  recipient: z.string().min(2, "Alıcı adı girin."),
  phone: z.string().min(10, "Telefon girin."),
  city: z.string().min(2, "İl girin."),
  district: z.string().min(2, "İlçe girin."),
  line: z.string().min(10, "Açık adres girin."),
  postCode: z.string().max(10).optional(),
});

const checkoutSchema = z.object({
  shipping: addressSchema,
  billingSameAsShipping: z.boolean(),
  billing: addressSchema.optional(),
  customerNote: z
    .string()
    .max(2000)
    .transform((value) => value.trim())
    .transform((value) => (value.length === 0 ? null : value)),
  acceptedTerms: z.literal(true, { message: "Mesafeli satış sözleşmesini onaylamanız gerekiyor." }),
  saveAddress: z.boolean(),
});

export async function placeOrder(payload: unknown): Promise<CheckoutState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Sipariş vermek için giriş yapmanız gerekiyor." };

  const parsed = checkoutSchema.safeParse(payload);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Bilgileri kontrol edin." };
  }

  const data = parsed.data;
  const billing = data.billingSameAsShipping ? data.shipping : data.billing;
  if (!billing) return { error: "Fatura adresini doldurun." };

  // Tutarlar istemciden değil, sepetin sunucudaki güncel fiyatlamasından geliyor
  const cart = await getPricedCart(user.id);
  const priceable = cart.items.filter((item) => !item.requiresQuote);

  if (priceable.length === 0) {
    return { error: "Sepetinizde fiyatlandırılmış ürün yok." };
  }

  const settings = await loadSettings(["bank_transfer_enabled"]);
  const bankTransferEnabled = readBoolean(settings, "bank_transfer_enabled", true);
  const bankAccounts = bankTransferEnabled
    ? await prisma.bankAccount.count({ where: { isActive: true } })
    : 0;

  const orderNumber = await generateOrderNumber();
  const order = await prisma.$transaction(async (tx) => {
    // Sözleşme onayı formda zorunlu; onaylanan metin arşivlenip siparişe bağlanır
    const terms = await acceptTerms(tx);
    const created = await tx.order.create({
      data: {
        orderNumber,
        userId: user.id,
        status: "AWAITING_PAYMENT",
        // Başlangıç tercihi: havale hesabı varsa havale. Kartla ödeme açıksa
        // müşteri sipariş sayfasında kartı da seçebilir; ödeme hangi yolla
        // alınırsa siparişe o yazılır (bkz. lib/payments)
        paymentMethod: bankAccounts > 0 ? "BANK_TRANSFER" : "MOKA",
        paymentStatus: "PENDING",
        subtotal: toLira(cart.subtotal),
        shippingCost: toLira(cart.shippingCost),
        taxRate: cart.taxRate,
        taxAmount: toLira(cart.taxAmount),
        grandTotal: toLira(cart.grandTotal),
        billingSnapshot: billing,
        shippingSnapshot: data.shipping,
        contactName: data.shipping.recipient,
        contactEmail: user.email ?? null,
        contactPhone: data.shipping.phone,
        customerNote: data.customerNote,
        ...terms,
        items: {
          create: priceable.map((item) => ({
            productId: item.productId,
            productName: item.productName,
            printWidthMm: item.printWidthMm,
            printHeightMm: item.printHeightMm,
            quantity: item.quantity,
            unitPrice: toLira(item.unitPrice),
            setupFee: toLira(item.setupTotal),
            lineTotal: toLira(item.lineTotal),
            selectedOptions: item.options,
            designUploadId: item.designUpload?.id ?? null,
          })),
        },
        events: {
          create: {
            status: "AWAITING_PAYMENT",
            note:
              bankAccounts > 0
                ? "Sipariş alındı, havale bildirimi bekleniyor."
                : "Sipariş alındı, ödeme için sizinle iletişime geçeceğiz.",
            isPublic: true,
          },
        },
      },
      select: { id: true, orderNumber: true },
    });

    // Sepet hatırlatmasından sonra geldiyse raporda o hatırlatmaya yazılır
    await attributeOrderToReminder(tx, { userId: user.id, orderId: created.id });

    // Siparişe dönüşen kalemler sepetten çıkarılır
    await tx.cartItem.deleteMany({
      where: { id: { in: priceable.map((item) => item.id) } },
    });

    return created;
  });

  if (data.saveAddress) {
    await prisma.address.create({
      data: {
        userId: user.id,
        kind: "SHIPPING",
        title: data.shipping.title || "Teslimat adresi",
        recipient: data.shipping.recipient,
        phone: data.shipping.phone,
        city: data.shipping.city,
        district: data.shipping.district,
        line: data.shipping.line,
        postCode: data.shipping.postCode || null,
      },
    });
  }

  revalidatePath("/sepet");
  revalidatePath("/hesabim");
  revalidatePath("/yonetim/siparisler");

  // Müşteriye onay, yöneticiye yeni sipariş e-postası — yanıt gittikten sonra
  after(() => notifyOrderPlaced(order.id));

  return { orderNumber: order.orderNumber };
}
