-- Tekrar çalıştırılması güvenli (IF NOT EXISTS): SQL Supabase'de elle uygulanmış
-- olsa da `prisma migrate deploy` hata vermeden kaydı tamamlar.

-- AlterTable
ALTER TABLE "Cart" ADD COLUMN IF NOT EXISTS "reminderSentAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "remindersOptOut" BOOLEAN NOT NULL DEFAULT false;
