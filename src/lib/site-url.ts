/**
 * Sitenin kanonik adresi. robots.txt, sitemap.xml ve mutlak bağlantılar
 * bunu kullanır. Vercel'de NEXT_PUBLIC_SITE_URL girilmemişse canlı alan adı.
 */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://logoluyakaipi.com").replace(
  /\/+$/,
  "",
);
