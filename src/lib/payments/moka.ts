import { createHash } from "node:crypto";

import { toLira } from "@/lib/money";
import {
  PaymentProviderError,
  type CallbackResult,
  type CardPaymentProvider,
  type StartInput,
  type StartResult,
} from "./types";

/**
 * Moka United kartla ödeme.
 *
 * DURUM: altyapı hazır, Moka'ya özel iki fonksiyon (start, verifyCallback)
 * Moka'nın resmi dokümanına göre tamamlanacak. Tamamlanana kadar
 * IMPLEMENTED = false kalır ve sitede "Kartla öde" hiç görünmez (bilgiler
 * girilmiş olsa bile).
 *
 * Doğrulanmış bilgiler (Moka'nın PHP/Go SDK'larından):
 *   - Test: https://service.refmoka.com · Canlı: https://service.moka.com
 *     MOKA_TEST_MODE="false" olmadıkça test adresi kullanılır; Moka United
 *     markasıyla adres değiştiyse MOKA_BASE_URL ile verilir
 *   - Her istekte PaymentDealerAuthentication: DealerCode, Username, Password,
 *     CheckKey = sha256_hex(DealerCode + "MK" + Username + "PD" + Password)
 *   - 3D ödeme: POST /PaymentDealer/DoDirectPaymentThreeD
 *   - İşlem sorgusu: POST /PaymentDealer/GetDealerPaymentTrxDetailList
 *     (PaymentId, OtherTrxCode)
 *
 * Dokümandan teyit edilecekler (developer.mokaunited.com — bu çalışmada
 * erişilemedi):
 *   1. Hesapta "Ortak Ödeme Sayfası" var mı? Varsa onu kullanın: kart bilgisi
 *      sitemize hiç gelmez (PCI yükü yok). Yoksa DoDirectPaymentThreeD için
 *      sitede kart formu gerekir ve kart bilgisi sunucumuzdan geçer.
 *   2. 3D sonrası RedirectUrl'e gelen alanlar ve hashValue doğrulama formülü.
 *   3. Tutar biçimi (ondalıklı TL mi), para birimi kodu ("TL"), başarılı
 *      işlemin ResultCode / durum değeri.
 *   4. Test kartları (developer.mokaunited.com › Test kartları).
 */

/** Moka'ya özel kısım tamamlanınca true yapın */
const IMPLEMENTED = false;

const BASE_URLS = {
  test: "https://service.refmoka.com",
  live: "https://service.moka.com",
} as const;

function config() {
  return {
    dealerCode: process.env.MOKA_DEALER_CODE ?? "",
    username: process.env.MOKA_USERNAME ?? "",
    password: process.env.MOKA_PASSWORD ?? "",
    baseUrl:
      process.env.MOKA_BASE_URL || BASE_URLS[process.env.MOKA_TEST_MODE === "false" ? "live" : "test"],
  };
}

/** sha256_hex(DealerCode + "MK" + Username + "PD" + Password) */
export function mokaCheckKey(dealerCode: string, username: string, password: string) {
  return createHash("sha256").update(`${dealerCode}MK${username}PD${password}`).digest("hex");
}

function authentication() {
  const { dealerCode, username, password } = config();
  return {
    DealerCode: dealerCode,
    Username: username,
    Password: password,
    CheckKey: mokaCheckKey(dealerCode, username, password),
  };
}

/** Moka'ya JSON istek; ağ/HTTP hatası PaymentProviderError olur */
export async function mokaRequest<T = unknown>(path: string, request: Record<string, unknown>) {
  const response = await fetch(`${config().baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      PaymentDealerAuthentication: authentication(),
      PaymentDealerRequest: request,
    }),
    signal: AbortSignal.timeout(30_000),
  }).catch((error: unknown) => {
    throw new PaymentProviderError(`Moka'ya ulaşılamadı: ${String(error)}`);
  });
  if (!response.ok) {
    throw new PaymentProviderError(`Moka HTTP ${response.status}`);
  }
  return (await response.json()) as {
    Data: T;
    ResultCode: string;
    ResultMessage: string;
    Exception: unknown;
  };
}

/** Tutar: kuruş → Moka'nın beklediği ondalıklı TL (dokümandan teyit edilecek) */
export function mokaAmount(amount: number) {
  return toLira(amount);
}

export const mokaProvider: CardPaymentProvider = {
  id: "moka",
  label: "Kredi / banka kartı",

  isReady() {
    const { dealerCode, username, password } = config();
    return IMPLEMENTED && Boolean(dealerCode && username && password);
  },

  async start(input: StartInput): Promise<StartResult> {
    // TODO(Moka): dokümana göre ortak ödeme sayfası ya da 3D ödeme başlatılır.
    // OtherTrxCode = input.paymentId (dönüşte ödemeyi bulmak için),
    // Amount = mokaAmount(input.amount), Currency = "TL",
    // InstallmentNumber = input.installment, ClientIP = input.clientIp,
    // RedirectUrl = input.callbackUrl. Moka'nın döndürdüğü adres
    // { kind: "redirect", url } olarak verilir.
    void input;
    throw new PaymentProviderError("Moka entegrasyonu henüz tamamlanmadı.");
  },

  async verifyCallback(params: URLSearchParams): Promise<CallbackResult> {
    // TODO(Moka): 1) dönüşteki hashValue dokümandaki formülle doğrulanır,
    // 2) güvence için işlem sunucudan sorgulanır:
    //    mokaRequest("/PaymentDealer/GetDealerPaymentTrxDetailList",
    //                { PaymentId: "", OtherTrxCode: paymentId })
    // ve tahsil edilen tutar paidAmount olarak (kuruş) döner. Doğrulanamayan
    // dönüşte hata fırlatılmalı.
    void params;
    throw new PaymentProviderError("Moka entegrasyonu henüz tamamlanmadı.");
  },
};
