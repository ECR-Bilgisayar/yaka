-- Tekrar çalıştırılması güvenli: SQL Supabase'de elle uygulanmış olsa da
-- `prisma migrate deploy` hata vermeden kaydı tamamlar.

-- CreateEnum (PostgreSQL'de CREATE TYPE IF NOT EXISTS yok; varsa atla)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'SitePageGroup') THEN
    CREATE TYPE "SitePageGroup" AS ENUM ('CORPORATE', 'HELP', 'LEGAL');
  END IF;
END $$;

-- AlterTable
ALTER TABLE "SitePage" ADD COLUMN IF NOT EXISTS "description" TEXT;
ALTER TABLE "SitePage" ADD COLUMN IF NOT EXISTS "group" "SitePageGroup" NOT NULL DEFAULT 'LEGAL';
ALTER TABLE "SitePage" ADD COLUMN IF NOT EXISTS "showInMenu" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "SitePage" ADD COLUMN IF NOT EXISTS "sortOrder" INTEGER NOT NULL DEFAULT 0;
