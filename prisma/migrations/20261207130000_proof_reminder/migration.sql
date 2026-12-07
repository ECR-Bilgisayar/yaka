-- Tekrar çalıştırılması güvenli (IF NOT EXISTS): SQL Supabase'de elle uygulanmış
-- olsa da `prisma migrate deploy` hata vermeden kaydı tamamlar.

-- AlterTable
ALTER TABLE "Proof" ADD COLUMN IF NOT EXISTS "reminderSentAt" TIMESTAMP(3);
