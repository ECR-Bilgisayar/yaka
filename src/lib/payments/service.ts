import { prisma } from "@/lib/prisma";
import { loadSettings, readBoolean } from "@/lib/settings";
import { toKurus, toLira } from "@/lib/money";
import { siteUrl } from "@/lib/site";
import { transitionOrder } from "@/lib/order-workflow";
import { requiresBillingInfo, requiresTermsAcceptance } from "@/lib/order-requirements";
import { mokaProvider } from "./moka";
import { testProvider } from "./test-provider";
import { PaymentProviderError, type CardPaymentProvider } from "./types";

/**
 * Kartla ödeme — sağlayıcıdan bağımsız akış.
 *
 *   startCardPayment     → Payment kaydı (PENDING) + sağlayıcıda başlatma
 *   completeCardPayment  → sağlayıcı dönüşü doğrulandıktan sonra: ödeme
 *                          PAID, sipariş "ödeme alındı" (bir kez), kayıtlar
 *
 * Sağlayıcı PAYMENT_PROVIDER ile seçilir ("moka" | "test"); tanımlı değilse
 * Moka. Moka bilgileri girilmemişse ya da panelde kapalıysa kartla ödeme
 * görünmez, yalnızca havale kalır. PAYMENT_PROVIDER="" kartı tamamen kapatır.
 */

const PROVIDERS: Record<string, CardPaymentProvider> = {
  moka: mokaProvider,
  test: testProvider,
};

/**
 * Kullanılabilir kart sağlayıcısı. Moka için panelde "Kredi kartı (Moka) ile
 * ödeme açık" da işaretli olmalı — teknik olarak hazır olsa bile kartla ödeme
 * panelden kapatılabilsin. Test sağlayıcısı bu ayara bakmaz.
 */
export async function cardProvider(): Promise<CardPaymentProvider | null> {
  const provider = PROVIDERS[process.env.PAYMENT_PROVIDER ?? "moka"];
  if (!provider?.isReady()) return null;
  if (provider.id === "moka") {
    const settings = await loadSettings(["moka_enabled"]);
    if (!readBoolean(settings, "moka_enabled", false)) return null;
  }
  return provider;
}

export function providerById(id: string): CardPaymentProvider | null {
  const provider = PROVIDERS[id];
  return provider?.isReady() ? provider : null;
}

export type StartOutcome =
  | {
      ok: true;
      redirect:
        | { kind: "redirect"; url: string }
        | { kind: "form"; url: string; fields: Record<string, string> };
    }
  | { ok: false; error: string };

export async function startCardPayment(input: {
  orderNumber: string;
  userId: string;
  clientIp: string;
}): Promise<StartOutcome> {
  const provider = await cardProvider();
  if (!provider) return { ok: false, error: "Kartla ödeme şu an kullanılamıyor." };

  const order = await prisma.order.findUnique({
    where: { orderNumber: input.orderNumber },
    select: {
      id: true,
      orderNumber: true,
      userId: true,
      status: true,
      grandTotal: true,
      termsAcceptedAt: true,
      billingSnapshot: true,
      paymentMethod: true,
      contactName: true,
      contactEmail: true,
      contactPhone: true,
      user: { select: { name: true, email: true, phone: true, accountType: true } },
      quote: { select: { id: true } },
      transferNote: { where: { status: "DECLARED" }, select: { id: true } },
      payments: { where: { status: "PAID" }, select: { id: true } },
    },
  });
  if (!order || order.userId !== input.userId) return { ok: false, error: "Sipariş bulunamadı." };
  if (order.status !== "AWAITING_PAYMENT") {
    return { ok: false, error: "Bu sipariş ödeme beklemiyor." };
  }
  if (requiresTermsAcceptance(order) || requiresBillingInfo(order)) {
    return { ok: false, error: "Önce sipariş sayfanızdaki onay adımını tamamlayın." };
  }
  // Alınmış ama siparişe işlenmemiş (kontrol bekleyen) ödeme: ikinci kez çekilmesin
  if (order.payments.length > 0) {
    return { ok: false, error: "Ödemeniz alındı ve kontrol ediliyor; tekrar ödeme yapmayın." };
  }
  if (order.transferNote.length > 0) {
    return {
      ok: false,
      error: "Bu sipariş için havale bildiriminiz inceleniyor; ikinci kez ödeme yapmayın.",
    };
  }

  const amount = toKurus(order.grandTotal);
  const payment = await prisma.payment.create({
    data: {
      orderId: order.id,
      method: "MOKA",
      status: "PENDING",
      amount: toLira(amount),
      installment: 1,
      providerRef: provider.id,
    },
    select: { id: true },
  });

  try {
    const result = await provider.start({
      paymentId: payment.id,
      orderNumber: order.orderNumber,
      amount,
      installment: 1,
      buyer: {
        name: order.user?.name ?? order.contactName ?? "",
        email: order.contactEmail ?? order.user?.email ?? null,
        phone: order.contactPhone ?? order.user?.phone ?? null,
      },
      clientIp: input.clientIp,
      callbackUrl: siteUrl(`/api/odeme/${provider.id}`),
    });
    await prisma.payment.update({
      where: { id: payment.id },
      data: { providerRawInit: (result.raw ?? { kind: result.kind, url: result.url }) as object },
    });
    return {
      ok: true,
      redirect:
        result.kind === "form"
          ? { kind: "form", url: result.url, fields: result.fields }
          : { kind: "redirect", url: result.url },
    };
  } catch (error) {
    const reason = error instanceof PaymentProviderError ? error.message : String(error);
    console.error("[odeme] başlatılamadı", reason);
    await prisma.payment.update({
      where: { id: payment.id },
      data: { status: "FAILED", failureReason: reason },
    });
    return {
      ok: false,
      error: "Ödeme başlatılamadı. Lütfen tekrar deneyin ya da havale ile ödeyin.",
    };
  }
}

export type CompleteOutcome = {
  orderNumber: string | null;
  result: "paid" | "failed" | "review";
  /** Sipariş bu dönüşle "ödeme alındı"ya geçtiyse (e-posta gönderilecek) */
  orderId?: string;
  transitioned?: boolean;
  message?: string | null;
};

/**
 * Sağlayıcı dönüşünü işler. Aynı dönüş birden çok kez gelebilir (çift tık,
 * sağlayıcının tekrar denemesi): ödeme yalnızca bir kez PAID olur, sipariş
 * yalnızca bir kez geçer.
 */
export async function completeCardPayment(
  provider: CardPaymentProvider,
  params: URLSearchParams,
): Promise<CompleteOutcome> {
  const callback = await provider.verifyCallback(params);

  const payment = await prisma.payment.findUnique({
    where: { id: callback.paymentId },
    select: {
      id: true,
      status: true,
      amount: true,
      providerRef: true,
      failureReason: true,
      order: { select: { id: true, orderNumber: true, status: true, paidAt: true } },
    },
  });
  if (!payment || payment.providerRef !== provider.id) {
    throw new PaymentProviderError("Ödeme kaydı bulunamadı.");
  }
  const orderNumber = payment.order.orderNumber;

  // Aynı dönüş tekrar geldi: ilk işlemin sonucu
  if (payment.status === "PAID") {
    return { orderNumber, result: payment.failureReason ? "review" : "paid" };
  }

  if (callback.outcome === "failed") {
    await prisma.payment.updateMany({
      where: { id: payment.id, status: "PENDING" },
      data: {
        status: "FAILED",
        failureReason: callback.message ?? "Ödeme tamamlanmadı.",
        providerTxnId: callback.providerTxnId ?? null,
        providerRawCallback: callback.raw as object,
      },
    });
    return { orderNumber, result: "failed", message: callback.message };
  }

  // Tahsil edilen tutar siparişle aynı olmalı
  const expected = toKurus(payment.amount);
  if (callback.paidAmount != null && callback.paidAmount !== expected) {
    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        status: "PAID",
        paidAt: new Date(),
        providerTxnId: callback.providerTxnId ?? null,
        providerRawCallback: callback.raw as object,
        failureReason: `Tutar uyuşmuyor: beklenen ${expected} kuruş, gelen ${callback.paidAmount} kuruş`,
      },
    });
    return { orderNumber, orderId: payment.order.id, result: "review" };
  }

  let transitioned = false;
  let handledElsewhere = false;
  await prisma.$transaction(async (tx) => {
    const updated = await tx.payment.updateMany({
      where: { id: payment.id, status: { in: ["PENDING", "FAILED"] } },
      data: {
        status: "PAID",
        paidAt: new Date(),
        failureReason: null,
        providerTxnId: callback.providerTxnId ?? null,
        providerRawCallback: callback.raw as object,
      },
    });
    if (updated.count === 0) {
      handledElsewhere = true; // eşzamanlı dönüş zaten işledi
      return;
    }

    const order = await tx.order.findUniqueOrThrow({
      where: { id: payment.order.id },
      select: { status: true, paidAt: true },
    });
    if (order.status === "AWAITING_PAYMENT") {
      await transitionOrder(tx, {
        orderId: payment.order.id,
        status: "PAYMENT_RECEIVED",
        note: "Kartla ödemeniz alındı.",
        data: {
          paymentStatus: "PAID",
          paymentMethod: "MOKA",
          paidAt: order.paidAt ?? new Date(),
        },
      });
      transitioned = true;
    }
  });

  return {
    orderNumber,
    orderId: payment.order.id,
    // Sipariş ödeme beklemiyorduysa (iptal edilmiş, havaleyle ödenmiş) para
    // alındı ama sipariş değişmedi: yöneticinin bakması gerekir
    result: transitioned || handledElsewhere ? "paid" : "review",
    transitioned,
  };
}
