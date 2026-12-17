/**
 * Sitenin kimliği — marka adı, alan adı ve varsayılan açıklama tek yerde.
 *
 * Site "Logolu Yaka İpi" markasıyla yayında; üretimi ve faturayı yapan şirket
 * ECR Etkinlik Bilgisayar. Şirket ünvanı panelden (Ayarlar › company_legal_name)
 * gelir; burada sadece panel boşken kullanılacak yedek değer var.
 */

export const SITE_NAME = "Logolu Yaka İpi";
export const SITE_DOMAIN = "logoluyakaipi.com";
export const OPERATOR_NAME = "ECR Etkinlik Bilgisayar";

/** Panelde ve MAIL_ADMIN_TO'da bildirim adresi yoksa yeni sipariş/teklif bildirimleri buraya gider */
export const DEFAULT_NOTIFICATION_EMAIL = "info@etkinlikbilgisayar.com";

export const SITE_TAGLINE = "Kurumsal logolu yaka ipi ve kart baskısı";

export const SITE_DESCRIPTION =
  "Firmanızın logosuyla baskılı yaka ipi, PVC ve ofset kart üretimi. 50 adetten başlayan kademeli fiyat, baskı öncesi dijital onay, Türkiye geneline kargo.";

/** Mutlak adresler (sitemap, canonical, e-posta linkleri) için kök adres */
export function siteUrl(path = "/"): string {
  const base = (
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.AUTH_URL ||
    `https://${SITE_DOMAIN}`
  ).replace(/\/+$/, "");
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

/** JSON-LD'yi <script> içine güvenle gömmek için — "</script>" kaçışı */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
