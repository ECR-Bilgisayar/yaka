import type { OrderStatus } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";

/**
 * Sipariş durum geçişleri.
 *
 * Panelden elle geçiş, havale onayı, proof gönderme/yanıtlama ve kargoya verme
 * aynı kuralla durum değiştiriyor: sipariş satırı güncellenir ve her geçiş
 * OrderEvent olarak kaydedilir. Bu modül o iki adımın hep birlikte
 * yapılmasını garanti eder.
 */

type Tx = Prisma.TransactionClient;

export type TransitionInput = {
  orderId: string;
  status: OrderStatus;
  note?: string | null;
  isPublic?: boolean;
  actorId?: string | null;
  /** Durumla birlikte yazılacak ek sipariş alanları */
  data?: Prisma.OrderUpdateInput;
};

export async function transitionOrder(tx: Tx, input: TransitionInput) {
  const { orderId, status, note = null, isPublic = true, actorId = null, data = {} } = input;

  await tx.order.update({
    where: { id: orderId },
    data: {
      ...data,
      status,
      ...(status === "DELIVERED" ? { deliveredAt: new Date() } : {}),
    },
  });

  await tx.orderEvent.create({
    data: { orderId, status, note, isPublic, actorId },
  });
}

/** Proof gönderilebilecek durumlar — ödeme alındıktan sonra, üretimden önce */
export const PROOF_SENDABLE: OrderStatus[] = [
  "PAYMENT_RECEIVED",
  "PROOF_PENDING",
  "PROOF_SENT",
  "REVISION_REQUESTED",
];

/** Kargo girilebilecek durumlar; SHIPPED'da ikinci koli eklenebilir */
export const SHIPPABLE: OrderStatus[] = ["PROOF_APPROVED", "IN_PRODUCTION", "SHIPPED"];

/**
 * Elle durum menüsünde gösterilmeyen hedefler — bunların kendi ekranı var
 * (proof gönderme, kargo girişi). Elle seçilirse görselsiz "onay bekleniyor"
 * ya da takip numarasız "kargoda" e-postası giderdi.
 */
export const DEDICATED_TARGETS: OrderStatus[] = ["PROOF_SENT", "SHIPPED"];

/** Müşterinin havale bildirebileceği durum */
export function canDeclareTransfer(order: { status: OrderStatus }) {
  // Kartla ödeme açıkken de müşteri havaleyi seçebilir; hangi yolla
  // ödendiği ödeme alınınca siparişe yazılır
  return order.status === "AWAITING_PAYMENT";
}

/** Son günü geçmiş, yanıt bekleyen onay görseli olan siparişler (Prisma filtresi) */
export function overdueProofFilter() {
  return {
    status: "PROOF_SENT" as const,
    proofs: { some: { status: "SENT" as const, expiresAt: { lt: new Date() } } },
  };
}

/** Yanıt bekleyen onay görselinin son günü geçti mi */
export function isPastDeadline(deadline: Date | null): boolean {
  return deadline !== null && deadline.getTime() < Date.now();
}
