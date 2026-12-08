import type { MetadataRoute } from "next";

import { prisma } from "@/lib/prisma";
import { siteUrl } from "@/lib/site";

// Ürün ve sayfalar panelden değişiyor; derleme anında dondurulmasın
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [products, pages, landings] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
      select: { slug: true, updatedAt: true },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.sitePage.findMany({
      where: { isActive: true },
      select: { slug: true, updatedAt: true, group: true, content: true },
    }),
    prisma.landingPage.findMany({
      where: { isActive: true },
      select: { slug: true, updatedAt: true },
      orderBy: { sortOrder: "asc" },
    }),
  ]);

  return [
    { url: siteUrl("/"), changeFrequency: "weekly", priority: 1 },
    ...products.map((product) => ({
      url: siteUrl(`/urun/${product.slug}`),
      lastModified: product.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.9,
    })),
    ...landings.map((page) => ({
      url: siteUrl(`/${page.slug}`),
      lastModified: page.updatedAt,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
    { url: siteUrl("/teklif"), changeFrequency: "monthly", priority: 0.6 },
    // [slug] sayfası içeriği boşsa 404 veriyor; boş sayfayı listeye koyma
    ...pages
      .filter((page) => page.content.trim().length > 0)
      .map((page) => ({
      url: siteUrl(`/${page.slug}`),
      lastModified: page.updatedAt,
      // Yardım ve kurumsal sayfalar aranır; yasal metinler değil
      changeFrequency: page.group === "LEGAL" ? ("yearly" as const) : ("monthly" as const),
      priority: page.group === "LEGAL" ? 0.2 : 0.6,
    })),
  ];
}
