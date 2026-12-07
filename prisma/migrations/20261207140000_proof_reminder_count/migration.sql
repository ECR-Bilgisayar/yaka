-- Tekrar çalıştırılması güvenli: SQL Supabase'de elle uygulanmış olsa da
-- `prisma migrate deploy` hata vermeden kaydı tamamlar.

-- AlterTable
ALTER TABLE "Proof" ADD COLUMN IF NOT EXISTS "reminderCount" INTEGER NOT NULL DEFAULT 0;

-- Önceki sürümde gönderilmiş (tek) hatırlatmalar 1 sayılır
UPDATE "Proof" SET "reminderCount" = 1
WHERE "reminderSentAt" IS NOT NULL AND "reminderCount" = 0;
