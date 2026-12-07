import type { OrderStatus } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { hasExpress, promisedShipDate } from "@/lib/production";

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
      ...(await promisedAtFor(tx, orderId, status)),
      status,
      ...(status === "DELIVERED" ? { deliveredAt: new Date() } : {}),
    },
  });

  await tx.orderEvent.create({
    data: { orderId, status, note, isPublic, actorId },
  });
}

/**
 * Üretim başlarken (baskı onayı ya da doğrudan üretime alma) tahmini kargoya
 * veriliş tarihi bir kez yazılır: panelde girilen üretim süresi, ekspres
 * seçildiyse ekspres süre (bkz. production.ts). Süre girilmemişse yazılmaz.
 */
async function promisedAtFor(tx: Tx, orderId: string, status: OrderStatus) {
  if (status !== "PROOF_APPROVED" && status !== "IN_PRODUCTION") return {};
  const order = await tx.order.findUnique({
    where: { id: orderId },
    select: { promisedAt: true, items: { select: { selectedOptions: true } } },
  });
  if (!order || order.promisedAt) return {};

  // Ayarlar işlemin içinden okunur: bu modül istemci bileşenlerine de
  // (sabitler için) giriyor, Prisma istemcisini doğrudan içe aktarmamalı
  const rows = await tx.setting.findMany({
    where: { key: { in: ["production_days", "express_production_days"] } },
    select: { key: true, value: true },
  });
  const days = (key: string) => {
    const value = rows.find((row) => row.key === key)?.value;
    return typeof value === "number" && Number.isFinite(value) ? value : null;
  };
  const promisedAt = promisedShipDate(
    new Date(),
    { productionDays: days("production_days"), expressDays: days("express_production_days") },
    hasExpress(order.items),
  );
  return promisedAt ? { promisedAt } : {};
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
