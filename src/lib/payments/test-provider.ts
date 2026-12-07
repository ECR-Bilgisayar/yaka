import { createHmac, timingSafeEqual } from "node:crypto";

import { siteUrl } from "@/lib/site";
import {
  PaymentProviderError,
  type CallbackResult,
  type CardPaymentProvider,
  type StartInput,
} from "./types";

/**
 * Test sağlayıcısı — gerçek para çekmez. "Banka sayfası" yerine sitedeki
 * /odeme/test sayfası açılır; orada "Başarılı" / "Başarısız" seçilir.
 * Dönüş imzalıdır (AUTH_SECRET), adres çubuğundan elle uydurulamaz.
 *
 * Yalnızca PAYMENT_PROVIDER=test iken ve üretim dışında çalışır: canlı sitede
 * yanlışlıkla açık kalırsa herkes ücretsiz sipariş verebilirdi.
 */

function sign(paymentId: string, outcome: string, amount: string) {
  return createHmac("sha256", process.env.AUTH_SECRET ?? "yaka-ipi-dev")
    .update(`test-odeme|${paymentId}|${outcome}|${amount}`)
    .digest("base64url");
}

/** /odeme/test sayfasının dönüş formu için imzalı alanlar */
export function testCallbackFields(paymentId: string, outcome: "paid" | "failed", amount: number) {
  return {
    paymentId,
    outcome,
    amount: String(amount),
    signature: sign(paymentId, outcome, String(amount)),
  };
}

export const testProvider: CardPaymentProvider = {
  id: "test",
  label: "Test ödemesi",

  isReady() {
    return process.env.NODE_ENV !== "production";
  },

  async start(input: StartInput) {
    const query = new URLSearchParams({
      p: input.paymentId,
      tutar: String(input.amount),
      siparis: input.orderNumber,
    });
    return { kind: "redirect", url: siteUrl(`/odeme/test?${query}`) };
  },

  async verifyCallback(params: URLSearchParams): Promise<CallbackResult> {
    const paymentId = params.get("paymentId") ?? "";
    const outcome = params.get("outcome");
    const amount = params.get("amount") ?? "";
    const signature = params.get("signature") ?? "";
    if (!paymentId || (outcome !== "paid" && outcome !== "failed")) {
      throw new PaymentProviderError("Eksik dönüş.");
    }
    const expected = Buffer.from(sign(paymentId, outcome, amount));
    const given = Buffer.from(signature);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
      throw new PaymentProviderError("İmza doğrulanamadı.");
    }
    return {
      paymentId,
      outcome,
      providerTxnId: `test-${paymentId}`,
      paidAmount: outcome === "paid" ? Number(amount) : null,
      message: outcome === "paid" ? null : "Test: ödeme reddedildi.",
      raw: { paymentId, outcome, amount },
    };
  },
};
