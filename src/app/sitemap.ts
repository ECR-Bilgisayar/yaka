import type { MetadataRoute } from "next";

import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site-url";

/**
 * sitemap.xml — ürünler ve yasal sayfalar panelden yönetildiği için liste
 * her istekte veritabanından üretilir; derleme anındaki hâline donmaz.
 * Hesap sayfaları (giriş, kayıt, şifre) dizine eklenmesin diye listede yok.
 */
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, pages] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      select: { slug: true, updatedAt: true },
    }),
    prisma.sitePage.findMany({
      where: { isActive: true },
      select: { slug: true, updatedAt: true, content: true },
    }),
  ]);

  return [
    { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1 },
    ...products.map((product) => ({
      url: `${SITE_URL}/urun/${product.slug}`,
      lastModified: product.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.9,
    })),
    { url: `${SITE_URL}/teklif`, changeFrequency: "monthly", priority: 0.7 },
    // [slug] sayfası içeriği boşsa 404 veriyor; boş sayfayı listeye koyma
    ...pages
      .filter((page) => page.content.trim().length > 0)
      .map((page) => ({
        url: `${SITE_URL}/${page.slug}`,
        lastModified: page.updatedAt,
        changeFrequency: "yearly" as const,
        priority: 0.3,
      })),
  ];
}
