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
 * Moka United kartla ödeme — Ortak Ödeme Sayfası (hosted checkout).
 *
 * Kart bilgisi sitemize hiç gelmez: müşteri Moka'nın sayfasına yönlendirilir,
 * 3D Secure sonrası Moka sonucu RedirectUrl'e (/api/odeme/moka) POST eder.
 *
 *   start          → /Api/WebPos/CreateWebPosRequest; dönen Url'e gidilir,
 *                    CodeForHash ödeme kaydında (providerRawInit) saklanır
 *   verifyCallback → hashValue, saklanan CodeForHash ile doğrulanır:
 *                    SHA256(CodeForHash.toUpperCase() + "T") başarılı,
 *                    "F" ile başarısız; ikisi de tutmazsa istek reddedilir
 *
 * Sitede görünmesi için: MOKA_DEALER_CODE / MOKA_USERNAME / MOKA_PASSWORD
 * girilmiş olmalı ve panelde "Kredi kartı (Moka)" açık olmalı. Taksit üst
 * sınırı paneldeki `moka_installments` ayarından okunur.
 *
 * Kaynak: developer.mokaunited.com (Ortak Ödeme Sayfası). Canlı bir ödemeyle
 * henüz denenmedi: ilk gerçek ödemede yakından izleyin.
 */

const WEBPOS_BASE_URL = "https://clientwebpos.mokaunited.com";

function config() {
  return {
    dealerCode: process.env.MOKA_DEALER_CODE ?? "",
    username: process.env.MOKA_USERNAME ?? "",
    password: process.env.MOKA_PASSWORD ?? "",
    baseUrl: process.env.MOKA_WEBPOS_BASE_URL || WEBPOS_BASE_URL,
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

/** Dönüşteki hashValue'nun anlamı; "invalid" = sahte ya da bozuk istek */
export function mokaHashOutcome(
  codeForHash: string,
  hashValue: string,
): "paid" | "failed" | "invalid" {
  const base = codeForHash.toUpperCase();
  const hash = (suffix: string) => createHash("sha256").update(`${base}${suffix}`).digest("hex");
  const given = hashValue.toLowerCase();
  if (given === hash("T")) return "paid";
  if (given === hash("F")) return "failed";
  return "invalid";
}

async function maxInstallment(): Promise<number | null> {
  const { loadSettings, readNumber } = await import("@/lib/settings");
  const value = readNumber(await loadSettings(["moka_installments"]), "moka_installments");
  return value && value > 1 ? Math.floor(value) : null;
}

type WebPosResponse = {
  Data: { Url: string; CodeForHash: string } | null;
  ResultCode: string;
  ResultMessage: string;
};

export const mokaProvider: CardPaymentProvider = {
  id: "moka",
  label: "Kredi / banka kartı",

  isReady() {
    const { dealerCode, username, password } = config();
    return Boolean(dealerCode && username && password);
  },

  async start(input: StartInput): Promise<StartResult> {
    const installments = await maxInstallment();
    const response = await fetch(`${config().baseUrl}/Api/WebPos/CreateWebPosRequest`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        PaymentDealerAuthentication: authentication(),
        WebPosRequest: {
          Amount: toLira(input.amount),
          Currency: "TL",
          ClientWebPosTypeId: 1,
          IsThreeD: 1,
          IsPoolPayment: 0,
          IsPreAuth: 0,
          IsTokenized: 0,
          Language: "tr",
          // Dönüşte ödeme kaydını bulmak için bizim ödeme kimliğimiz
          OtherTrxCode: input.paymentId,
          ReturnHash: 1,
          RedirectUrl: input.callbackUrl,
          ShowCardBinInstallment: installments ? 1 : 0,
          IsIncludedCommissionAmount: installments ? true : undefined,
          InstallmentList: installments
            ? Array.from({ length: installments }, (_, index) => index + 1)
            : undefined,
          BuyerInformation: {
            BuyerFullName: input.buyer.name,
            BuyerEmail: input.buyer.email ?? undefined,
            BuyerGsmNumber: input.buyer.phone ? input.buyer.phone.replace(/\D/g, "") : undefined,
          },
        },
      }),
      signal: AbortSignal.timeout(30_000),
    }).catch((error: unknown) => {
      throw new PaymentProviderError(`Moka'ya ulaşılamadı: ${String(error)}`);
    });

    const result = (await response.json().catch(() => null)) as WebPosResponse | null;
    if (!response.ok || !result || result.ResultCode !== "Success" || !result.Data) {
      throw new PaymentProviderError(
        `Moka ödeme başlatılamadı: ${result?.ResultMessage || `HTTP ${response.status}`}`,
      );
    }

    return {
      kind: "redirect",
      url: result.Data.Url,
      raw: { ResultCode: result.ResultCode, Url: result.Data.Url, CodeForHash: result.Data.CodeForHash },
    };
  },

  async verifyCallback(params: URLSearchParams): Promise<CallbackResult> {
    const paymentId = params.get("OtherTrxCode") ?? "";
    const hashValue = params.get("hashValue") ?? "";
    if (!paymentId || !hashValue) throw new PaymentProviderError("Eksik Moka dönüşü.");

    const { prisma } = await import("@/lib/prisma");
    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
      select: { providerRef: true, providerRawInit: true },
    });
    const init = payment?.providerRawInit as { CodeForHash?: unknown } | null | undefined;
    if (payment?.providerRef !== "moka" || typeof init?.CodeForHash !== "string") {
      throw new PaymentProviderError("Moka ödeme kaydı bulunamadı.");
    }

    const outcome = mokaHashOutcome(init.CodeForHash, hashValue);
    if (outcome === "invalid") throw new PaymentProviderError("Moka dönüşü doğrulanamadı.");

    const message = params.get("resultMessage");
    return {
      paymentId,
      outcome,
      providerTxnId: params.get("trxCode") || null,
      paidAmount: null,
      message: outcome === "paid" ? null : message || "Ödeme tamamlanamadı.",
      raw: Object.fromEntries(params),
    };
  },
};
