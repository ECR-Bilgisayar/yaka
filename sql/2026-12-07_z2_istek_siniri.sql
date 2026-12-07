-- İstek sınırlama sayaçları: RateLimit tablosu
-- prisma/migrations/20261207160000_rate_limit ile aynı; `pnpm build:deploy`
-- bunu zaten uygular, elle çalıştırmak da sorun çıkarmaz (tekrar çalıştırılabilir).
-- Tablo yoksa site çalışmaya devam eder ama sınırlama devre dışı kalır.
-- Supabase › SQL Editor'de çalıştırılabilir.

BEGIN;

-- CreateTable
CREATE TABLE IF NOT EXISTS "RateLimit" (
    "key" TEXT NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL,
    CONSTRAINT "RateLimit_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "RateLimit_windowStart_idx" ON "RateLimit"("windowStart");

COMMIT;
