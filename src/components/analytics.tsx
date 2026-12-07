"use client";

import Script from "next/script";
import { useEffect, useState, useSyncExternalStore } from "react";

import {
  CONSENT_EVENT,
  readConsent,
  track,
  type AnalyticsEvent,
  type AnalyticsIds,
} from "@/lib/analytics";

function subscribe(onChange: () => void) {
  window.addEventListener(CONSENT_EVENT, onChange);
  return () => window.removeEventListener(CONSENT_EVENT, onChange);
}

/**
 * gtag etiketi — yalnızca analiz çerezine rıza verilmişse yüklenir.
 * Rıza sonradan geri alınırsa sayfa yenilenene kadar yüklü kalır ama
 * `track` rızayı her olayda yeniden kontrol ettiği için olay gönderilmez.
 */
export function Analytics({ ids }: { ids: AnalyticsIds }) {
  const consent = useSyncExternalStore(subscribe, readConsent, () => null);
  const primary = ids.ga ?? ids.ads;
  if (!primary || consent !== "all") return null;

  const configs = [ids.ga, ids.ads]
    .filter(Boolean)
    // IP anonimleştirme GA4'te varsayılan; sayfa görüntülemeyi gtag kendisi gönderir
    .map((id) => `gtag('config', '${id}');`)
    .join("\n");

  return (
    <>
      <Script
        id="gtag-src"
        src={`https://www.googletagmanager.com/gtag/js?id=${primary}`}
        strategy="afterInteractive"
      />
      <Script id="gtag-init" strategy="afterInteractive">
        {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
window.gtag = gtag;
gtag('js', new Date());
${configs}`}
      </Script>
    </>
  );
}

/**
 * Sayfa açıldığında bir kez olay gönderir (ürün görüntüleme, ödeme başlangıcı,
 * sipariş). Etiket sayfa açılışından biraz sonra yükleniyor; bu yüzden kısa
 * bir süre gtag'in hazır olmasını bekler.
 */
export function TrackOnMount({ event }: { event: AnalyticsEvent }) {
  const [sent, setSent] = useState(false);
  const key = JSON.stringify(event);

  useEffect(() => {
    if (sent) return;
    let tries = 0;
    const timer = window.setInterval(() => {
      tries += 1;
      if (typeof window.gtag === "function") {
        track(JSON.parse(key) as AnalyticsEvent);
        setSent(true);
        window.clearInterval(timer);
      } else if (tries > 20 || readConsent() !== "all") {
        window.clearInterval(timer);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [key, sent]);

  return null;
}
