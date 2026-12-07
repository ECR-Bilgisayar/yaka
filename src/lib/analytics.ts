/**
 * Analitik — Google Analytics 4 ve isteğe bağlı Google Ads.
 *
 * Kimlikler panelden girilir (Ayarlar › Analitik). Etiket yalnızca ziyaretçi
 * çerez bandında "Kabul et" dediyse yüklenir; KVKK'ya göre analiz çerezi açık
 * rıza ister. Rıza yoksa olaylar hiç gönderilmez — kuyruğa da alınmaz.
 *
 * Bu modül hem sunucuda (kimlik doğrulama) hem tarayıcıda (olay) kullanılır;
 * sunucuya özgü bir şey import etmemeli.
 */

export const CONSENT_COOKIE = "cerez_tercihi";
/** Rıza değişince yayılan tarayıcı olayı — etiket yeniden değerlendirilir */
export const CONSENT_EVENT = "cerez-tercihi-degisti";

export type AnalyticsIds = { ga: string | null; ads: string | null };

/**
 * Panelden gelen değer script adresine ve satır içi koda girdiği için sıkı
 * biçim kontrolü şart: yanlış/zararlı değer hiç kullanılmaz.
 */
export function sanitizeIds(ga: string | null, ads: string | null): AnalyticsIds {
  const cleanGa = ga?.trim().toUpperCase() ?? "";
  const cleanAds = ads?.trim().toUpperCase() ?? "";
  return {
    ga: /^G-[A-Z0-9]{4,20}$/.test(cleanGa) ? cleanGa : null,
    ads: /^AW-\d{6,15}$/.test(cleanAds) ? cleanAds : null,
  };
}

export function readConsent(): "all" | "essential" | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(?:^|; )${CONSENT_COOKIE}=([^;]*)`));
  const value = match?.[1];
  return value === "all" || value === "essential" ? value : null;
}

type Gtag = (...args: unknown[]) => void;
declare global {
  interface Window {
    gtag?: Gtag;
    dataLayer?: unknown[];
  }
}

export type AnalyticsItem = {
  item_id: string;
  item_name: string;
  item_category?: string;
  price?: number;
  quantity?: number;
};

export type AnalyticsEvent =
  | { name: "view_item"; params: { currency: "TRY"; value?: number; items: AnalyticsItem[] } }
  | { name: "add_to_cart"; params: { currency: "TRY"; value: number; items: AnalyticsItem[] } }
  | { name: "begin_checkout"; params: { currency: "TRY"; value: number; items: AnalyticsItem[] } }
  | {
      name: "purchase";
      params: {
        transaction_id: string;
        currency: "TRY";
        value: number;
        tax: number;
        shipping: number;
        items: AnalyticsItem[];
      };
    }
  | { name: "generate_lead"; params: { currency: "TRY"; value?: number; lead_source: string } }
  | { name: "sign_up"; params: { method: string } };

/** Olay gönderir; etiket yüklü değilse (rıza yok ya da kimlik yok) sessizce geçer */
export function track(event: AnalyticsEvent) {
  if (typeof window === "undefined" || typeof window.gtag !== "function") return;
  if (readConsent() !== "all") return;
  window.gtag("event", event.name, event.params);
}
