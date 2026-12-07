import path from "node:path";

/**
 * Uçtan uca testlerin ortak ayarları. Testler ayrı bir veritabanına karşı
 * çalışır (E2E_DATABASE_URL); `pnpm test:e2e` her çalıştırmada bu veritabanını
 * SIFIRLAR. Adında "test" geçmeyen veritabanında çalışmayı reddeder.
 */
export const E2E = {
  port: 3200,
  smtpPort: 2626,
  baseURL: "http://localhost:3200",
  databaseUrl: process.env.E2E_DATABASE_URL ?? "",
  cronSecret: "e2e-cron-secret",
  authSecret: "e2e-auth-secret-0123456789abcdef",
  // Komutlar proje kökünden çalışır (pnpm test:e2e)
  mailDir: path.resolve("e2e", ".mail"),
  stateDir: path.resolve("e2e", ".auth"),
  admin: { email: "yonetici@e2e.test", password: "e2e-yonetici-1" },
  customer: {
    email: "musteri@e2e.test",
    password: "e2e-musteri-1",
    name: "E2E Müşteri",
    company: "E2E Organizasyon Ltd. Şti.",
  },
  adminNotify: "bildirim@e2e.test",
} as const;

/** Sitenin test sırasında kullandığı ortam değişkenleri */
export function serverEnv(): Record<string, string> {
  return {
    DATABASE_URL: E2E.databaseUrl,
    AUTH_SECRET: E2E.authSecret,
    AUTH_URL: E2E.baseURL,
    AUTH_TRUST_HOST: "true",
    NEXT_PUBLIC_SITE_URL: E2E.baseURL,
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: String(E2E.smtpPort),
    SMTP_SECURE: "false",
    MAIL_FROM: "Logolu Yaka İpi <bilgi@e2e.test>",
    MAIL_ADMIN_TO: E2E.adminNotify,
    CRON_SECRET: E2E.cronSecret,
    // Kartla ödeme test sağlayıcısıyla (gerçek para çekilmez)
    PAYMENT_PROVIDER: "test",
    // Testler yerel dosya deposunu kullanır (S3'e gitmez)
    S3_BUCKET: "",
    S3_ACCESS_KEY_ID: "",
    S3_SECRET_ACCESS_KEY: "",
  };
}

export function assertTestDatabase(url: string) {
  if (!url) {
    throw new Error(
      "E2E_DATABASE_URL tanımlı değil. Ayrı bir test veritabanı adresi verin, ör. postgresql://postgres:postgres@localhost:5432/yaka_test",
    );
  }
  const name = new URL(url).pathname.replace(/^\//, "");
  if (!/test/i.test(name)) {
    throw new Error(
      `E2E_DATABASE_URL "${name}" veritabanını gösteriyor. Testler veritabanını sıfırladığı için adında "test" geçen ayrı bir veritabanı kullanın.`,
    );
  }
}
