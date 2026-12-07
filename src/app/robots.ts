import type { MetadataRoute } from "next";

import { siteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Üye, sipariş ve yönetim ekranları aramada çıkmasın
      disallow: [
        "/yonetim",
        "/hesabim",
        "/sepet",
        "/siparis",
        "/giris",
        "/kayit",
        "/sifremi-unuttum",
        "/sifre-yenile",
        "/e-posta-tercihi",
        "/api/",
      ],
    },
    sitemap: siteUrl("/sitemap.xml"),
  };
}
