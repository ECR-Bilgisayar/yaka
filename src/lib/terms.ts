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
