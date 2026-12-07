-- Tekrar çalıştırılması güvenli (IF NOT EXISTS): SQL Supabase'de elle uygulanmış
-- olsa da `prisma migrate deploy` hata vermeden kaydı tamamlar.

-- CreateTable
CREATE TABLE IF NOT EXISTS "RateLimit" (
    "key" TEXT NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL,
    CONSTRAINT "RateLimit_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "RateLimit_windowStart_idx" ON "RateLimit"("windowStart");
