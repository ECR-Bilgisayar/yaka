import { prisma } from "@/lib/prisma";
import type { Seller } from "@/lib/terms-hash";
import type { Address, ContractData, SelectedOption } from "@/lib/contract-document";

export { contractFileName, renderContractHtml } from "@/lib/contract-document";
export type { ContractData } from "@/lib/contract-document";

/**
 * Siparişe özel mesafeli satış sözleşmesi belgesi.
 *
 * Sözleşme metni panelde genel olarak yazılır; taraflar, ürün, bedel ve
 * teslimat bilgisi her siparişte farklı. Belge ikisini birleştirir:
 *   - metin ve satıcı: onay anındaki arşiv kopyası (TermsSnapshot),
 *   - alıcı, kalemler, tutarlar, adresler: siparişte zaten dondurulmuş hali.
 * Böylece belge her açıldığında aynı içeriği verir.
 *
 * Tek bir HTML çıktısı var: e-posta eki, müşteri ve yönetici görüntüleme
 * aynı belgeyi kullanır (yazdırılabilir, dış dosya gerektirmez).
 */

function asAddress(value: unknown): Address | null {
  return value && typeof value === "object" ? (value as Address) : null;
}

/** Siparişin sözleşme belgesi; sözleşme henüz onaylanmadıysa null */
export async function loadContract(where: { id: string } | { orderNumber: string }) {
  const order = await prisma.order.findUnique({
    where,
    select: {
      id: true,
      orderNumber: true,
      userId: true,
      createdAt: true,
      termsAcceptedAt: true,
      termsVersion: true,
      paymentMethod: true,
      subtotal: true,
      discountTotal: true,
      shippingCost: true,
      taxRate: true,
      taxAmount: true,
      grandTotal: true,
      billingSnapshot: true,
      shippingSnapshot: true,
      contactName: true,
      contactEmail: true,
      contactPhone: true,
      user: { select: { name: true, email: true, phone: true } },
      termsSnapshot: { select: { title: true, content: true, seller: true } },
      items: {
        select: {
          productName: true,
          quantity: true,
          unitPrice: true,
          setupFee: true,
          lineTotal: true,
          selectedOptions: true,
        },
      },
    },
  });
  if (!order || !order.termsAcceptedAt) return order ? { order, contract: null } : null;

  const contract: ContractData = {
    orderNumber: order.orderNumber,
    orderedAt: order.createdAt,
    acceptedAt: order.termsAcceptedAt,
    version: order.termsVersion ?? "",
    paymentMethod: order.paymentMethod,
    buyer: {
      name: order.user?.name ?? order.contactName ?? "",
      email: order.user?.email ?? order.contactEmail,
      phone: order.contactPhone ?? order.user?.phone ?? null,
    },
    billing: asAddress(order.billingSnapshot),
    shipping: asAddress(order.shippingSnapshot),
    items: order.items.map((item) => ({
      name: item.productName,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      setupFee: item.setupFee,
      lineTotal: item.lineTotal,
      options: Array.isArray(item.selectedOptions)
        ? (item.selectedOptions as SelectedOption[])
            .map((option) => option?.label)
            .filter((label): label is string => typeof label === "string" && label.length > 0)
        : [],
    })),
    totals: {
      subtotal: order.subtotal,
      discount: order.discountTotal,
      shipping: order.shippingCost,
      taxRate: order.taxRate,
      tax: order.taxAmount,
      grand: order.grandTotal,
    },
    terms: order.termsSnapshot
      ? {
          title: order.termsSnapshot.title,
          content: order.termsSnapshot.content,
          seller: order.termsSnapshot.seller as Seller,
        }
      : null,
  };
  return { order, contract };
}

