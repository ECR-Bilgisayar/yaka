import type { Kurus } from "@/lib/money";

/**
 * Kartla ödeme sağlayıcısı sözleşmesi. Site tarafı (ödeme başlatma, dönüş,
 * siparişi "ödeme alındı"ya geçirme, e-postalar, kayıtlar) sağlayıcıdan
 * bağımsız; her sağlayıcı yalnızca bu iki işi yapar:
 *   1. start: ödemeyi sağlayıcıda başlatır, müşterinin gideceği adresi döner.
 *   2. verifyCallback: sağlayıcının dönüşünü DOĞRULAR ve sonucu söyler.
 *
 * Kart bilgisi bu katmandan geçmez: müşteri kartını sağlayıcının (bankanın /
 * Moka'nın) sayfasında girer.
 */

export type StartInput = {
  /** Bizim ödeme kaydımızın kimliği — sağlayıcıya sipariş kodu olarak gider */
  paymentId: string;
  orderNumber: string;
  amount: Kurus;
  installment: number;
  buyer: { name: string; email: string | null; phone: string | null };
  clientIp: string;
  /** Sağlayıcının ödeme sonunda müşteriyi göndereceği adres (mutlak) */
  callbackUrl: string;
};

export type StartResult =
  /** Müşteri bu adrese yönlendirilir */
  | { kind: "redirect"; url: string; raw?: unknown }
  /** Müşterinin tarayıcısı bu alanları bu adrese POST eder */
  | { kind: "form"; url: string; fields: Record<string, string>; raw?: unknown };

export type CallbackResult = {
  paymentId: string;
  outcome: "paid" | "failed";
  /** Sağlayıcının işlem numarası */
  providerTxnId?: string | null;
  /** Sağlayıcının bildirdiği tahsil edilen tutar (biliniyorsa) — kontrol için */
  paidAmount?: Kurus | null;
  message?: string | null;
  /** Kayıt için ham dönüş (kart bilgisi içermemeli) */
  raw: unknown;
};

export interface CardPaymentProvider {
  /** Adreslerde ve kayıtlarda geçen kısa ad: "moka", "test" */
  readonly id: string;
  /** Müşteriye gösterilen ad */
  readonly label: string;
  /** Bilgileri girilmiş ve kullanıma hazır mı */
  isReady(): boolean;
  start(input: StartInput): Promise<StartResult>;
  /**
   * Dönüş isteğini doğrular. Sahte/eksik/değiştirilmiş isteklerde hata
   * fırlatmalı — doğrulanmamış dönüşle sipariş asla "ödendi" sayılmaz.
   */
  verifyCallback(params: URLSearchParams): Promise<CallbackResult>;
}

export class PaymentProviderError extends Error {}
