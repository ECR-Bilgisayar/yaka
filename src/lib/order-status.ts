import type { OrderStatus, PaymentStatus, ProofStatus, QuoteStatus } from "@/generated/prisma/enums";

type StatusMeta = {
  label: string;
  /** badge sınıfları — panel ve müşteri ekranında ortak */
  tone: "neutral" | "flame" | "sage" | "amber" | "muted";
  /** müşteriye gösterilen açıklama */
  hint?: string;
};

export const ORDER_STATUS_META: Record<OrderStatus, StatusMeta> = {
  DRAFT: { label: "Taslak", tone: "muted" },
  AWAITING_PAYMENT: {
    label: "Ödeme Bekleniyor",
    tone: "amber",
    hint: "Ödeme tamamlandığında üretim sürecini başlatıyoruz.",
  },
  PAYMENT_RECEIVED: {
    label: "Ödeme Alındı",
    tone: "sage",
    hint: "Ödemeniz bize ulaştı, baskı öncesi onay görselinizi hazırlıyoruz.",
  },
  PROOF_PENDING: {
    label: "Onay Görseli Hazırlanıyor",
    tone: "neutral",
    hint: "Tasarımınız baskı ölçülerine yerleştiriliyor.",
  },
  PROOF_SENT: {
    label: "Onayınız Bekleniyor",
    tone: "flame",
    hint: "Gönderdiğimiz görseli onaylayın; onaydan sonra üretime alıyoruz.",
  },
  REVISION_REQUESTED: {
    label: "Revizyonda",
    tone: "amber",
    hint: "Talebiniz doğrultusunda tasarım güncelleniyor.",
  },
  PROOF_APPROVED: {
    label: "Onaylandı",
    tone: "sage",
    hint: "Onayınız alındı, üretim sırasına girdi.",
  },
  IN_PRODUCTION: { label: "Üretimde", tone: "flame", hint: "Siparişiniz üretim hattında." },
  SHIPPED: { label: "Kargoda", tone: "sage", hint: "Kargoya teslim edildi." },
  DELIVERED: { label: "Teslim Edildi", tone: "sage" },
  ON_HOLD: {
    label: "Beklemede",
    tone: "amber",
    hint: "Siparişin ilerlemesi için sizinle iletişime geçeceğiz.",
  },
  CANCELLED: { label: "İptal", tone: "muted" },
};

/** Müşteri panelindeki ilerleme çizgisi — iptal/beklemede bu akışın dışında */
export const CUSTOMER_TIMELINE: OrderStatus[] = [
  "AWAITING_PAYMENT",
  "PAYMENT_RECEIVED",
  "PROOF_SENT",
  "PROOF_APPROVED",
  "IN_PRODUCTION",
  "SHIPPED",
  "DELIVERED",
];

/** Admin panelinde bir siparişin geçebileceği makul sonraki durumlar */
export const NEXT_STATUSES: Record<OrderStatus, OrderStatus[]> = {
  DRAFT: ["AWAITING_PAYMENT", "CANCELLED"],
  AWAITING_PAYMENT: ["PAYMENT_RECEIVED", "ON_HOLD", "CANCELLED"],
  PAYMENT_RECEIVED: ["PROOF_PENDING", "ON_HOLD", "CANCELLED"],
  PROOF_PENDING: ["PROOF_SENT", "ON_HOLD", "CANCELLED"],
  PROOF_SENT: ["PROOF_APPROVED", "REVISION_REQUESTED", "ON_HOLD", "CANCELLED"],
  REVISION_REQUESTED: ["PROOF_SENT", "ON_HOLD", "CANCELLED"],
  PROOF_APPROVED: ["IN_PRODUCTION", "ON_HOLD", "CANCELLED"],
  IN_PRODUCTION: ["SHIPPED", "ON_HOLD"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: [],
  ON_HOLD: ["AWAITING_PAYMENT", "PAYMENT_RECEIVED", "PROOF_PENDING", "IN_PRODUCTION", "CANCELLED"],
  CANCELLED: [],
};

/**
 * Elle seçilebilecek sonraki durumlar. Panelde "Baskı öncesi dijital onay
 * zorunlu" kapalıysa ödemesi alınan sipariş doğrudan üretime alınabilir.
 */
export function nextStatuses(
  current: OrderStatus,
  options: { proofRequired: boolean } = { proofRequired: true },
): OrderStatus[] {
  const next = NEXT_STATUSES[current];
  if (!options.proofRequired && current === "PAYMENT_RECEIVED") {
    return ["IN_PRODUCTION", ...next];
  }
  return next;
}

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  PENDING: "Bekliyor",
  AUTHORIZED: "Provizyon",
  PAID: "Ödendi",
  FAILED: "Başarısız",
  REFUNDED: "İade Edildi",
  PARTIALLY_REFUNDED: "Kısmi İade",
};

export const PROOF_STATUS_LABEL: Record<ProofStatus, string> = {
  SENT: "Gönderildi",
  APPROVED: "Onaylandı",
  REVISION_REQUESTED: "Revizyon İstendi",
  EXPIRED: "Süresi Doldu",
};

export const QUOTE_STATUS_LABEL: Record<QuoteStatus, string> = {
  NEW: "Yeni",
  CONTACTED: "İletişime Geçildi",
  QUOTED: "Teklif Verildi",
  WON: "Kazanıldı",
  LOST: "Kaybedildi",
};

export const TONE_CLASS: Record<StatusMeta["tone"], string> = {
  neutral: "border-line bg-paper-sunken text-ink-soft",
  flame: "border-flame-100 bg-flame-50 text-flame-700",
  sage: "border-sage-500/25 bg-sage-50 text-sage-600",
  amber: "border-amber-line/30 bg-[#fbf3e3] text-amber-line",
  muted: "border-line-soft bg-paper-sunken text-ink-muted",
};

export function orderStatusBadgeClass(status: OrderStatus) {
  return TONE_CLASS[ORDER_STATUS_META[status].tone];
}
