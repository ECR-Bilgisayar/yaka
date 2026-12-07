import { prisma } from "@/lib/prisma";

/**
 * Mesafeli satış sözleşmesi.
 *
 * Onay siparişe tarih ve sürümle yazılır. Sürüm, sözleşme sayfasının o anki
 * son güncellenme zamanıdır — metin sonradan değişse de müşterinin hangi
 * metni onayladığı bilinir (metnin kendisi panelde düzenlenir; eski sürümler
 * tutulmuyor, gerekirse sayfa geçmişi ayrıca saklanmalı).
 */

export const TERMS_SLUG = "mesafeli-satis-sozlesmesi";

export async function currentTerms(): Promise<{ href: string | null; version: string }> {
  const page = await prisma.sitePage.findUnique({
    where: { slug: TERMS_SLUG },
    select: { isActive: true, content: true, updatedAt: true },
  });
  const published = Boolean(page?.isActive && page.content.trim());
  return {
    href: published ? `/${TERMS_SLUG}` : null,
    // Metin yayınlanmamışsa bu da kayda geçsin
    version: published ? page!.updatedAt.toISOString() : "yayinlanmamis",
  };
}

/**
 * Siparişte müşterinin sözleşmeyi ayrıca onaylaması gerekiyor mu?
 *
 * Sitedeki siparişlerde onay ödeme adımında alınır (termsAcceptedAt dolu
 * gelir). Tekliften açılan siparişte onay yalnızca BİREYSEL müşteriden
 * istenir — mesafeli satış mevzuatı tüketiciyi korur; kurumsal (tacir)
 * alıcıda zorunlu değil. Kurumsal siparişte alan boş kalır: onay alınmadı,
 * gerekmedi — sahte "onaylandı" kaydı yazılmaz.
 */
export function requiresTermsAcceptance(order: {
  termsAcceptedAt: Date | null;
  status: string;
  user: { accountType: string } | null;
}): boolean {
  if (order.termsAcceptedAt || order.status === "CANCELLED") return false;
  return order.user?.accountType !== "CORPORATE";
}
