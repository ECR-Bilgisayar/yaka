import { NextResponse } from "next/server";
import { after } from "next/server";

import { sendAdminMail } from "@/lib/mail";
import { notifyOrderStatusChanged } from "@/lib/notifications";
import { completeCardPayment, providerById } from "@/lib/payments/service";
import { siteUrl } from "@/lib/site";

/**
 * Kartla ödeme dönüşü. Sağlayıcı müşteriyi ödeme sonunda buraya gönderir
 * (çoğunlukla form POST, bazen GET). Dönüş sağlayıcı tarafından doğrulanır;
 * müşteri sonuçla birlikte sipariş sayfasına yönlendirilir.
 *
 * Oturum çerezi gerekmez (bankadan gelen POST'ta çerez gönderilmez); ödeme
 * kaydı dönüşteki kimlikten bulunur.
 */
export const dynamic = "force-dynamic";

async function handle(request: Request, saglayici: string) {
  const provider = providerById(saglayici);
  if (!provider) return NextResponse.json({ error: "Bilinmeyen sağlayıcı." }, { status: 404 });

  const params = new URL(request.url).searchParams;
  if (request.method === "POST") {
    const form = await request.formData().catch(() => null);
    form?.forEach((value, key) => {
      if (typeof value === "string") params.set(key, value);
    });
  }

  try {
    const outcome = await completeCardPayment(provider, params);
    const status =
      outcome.result === "paid"
        ? "basarili"
        : outcome.result === "failed"
          ? "basarisiz"
          : "inceleme";

    if (outcome.transitioned && outcome.orderId) {
      const orderId = outcome.orderId;
      after(async () => {
        await notifyOrderStatusChanged(orderId, "PAYMENT_RECEIVED", "Kartla ödemeniz alındı.");
        await sendAdminMail({
          subject: `Kartla ödeme alındı — ${outcome.orderNumber}`,
          paragraphs: [`${outcome.orderNumber} siparişinin ödemesi kartla alındı.`],
          action: { label: "Panelde aç", href: `/yonetim/siparisler/${orderId}` },
        });
      });
    }
    if (outcome.result === "review" && outcome.orderId) {
      const orderId = outcome.orderId;
      after(() =>
        sendAdminMail({
          subject: `Kartla ödeme kontrol gerektiriyor — ${outcome.orderNumber}`,
          paragraphs: [
            `${outcome.orderNumber} siparişi için kartla ödeme alındı ama sipariş otomatik olarak "ödeme alındı"ya geçirilmedi (tutar uyuşmuyor ya da sipariş ödeme beklemiyordu).`,
            "Sipariş detayındaki ödeme kayıtlarını kontrol edin; gerekiyorsa iade edin ya da siparişi elle ilerletin.",
          ],
          action: { label: "Panelde aç", href: `/yonetim/siparisler/${orderId}` },
        }),
      );
    }

    return NextResponse.redirect(
      siteUrl(`/hesabim/${outcome.orderNumber}?odeme=${status}#odeme`),
      303,
    );
  } catch (error) {
    console.error(`[odeme] dönüş işlenemedi (${saglayici})`, error);
    return NextResponse.redirect(siteUrl("/hesabim?odeme=hata"), 303);
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ saglayici: string }> },
) {
  return handle(request, (await params).saglayici);
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ saglayici: string }> },
) {
  return handle(request, (await params).saglayici);
}
