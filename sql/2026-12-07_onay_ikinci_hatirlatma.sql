-- Baskı onayı ikinci hatırlatma: Proof.reminderCount
-- prisma/migrations/20261207140000_proof_reminder_count ile aynı;
-- `pnpm build:deploy` bunu zaten uygular, elle çalıştırmak da sorun çıkarmaz
-- (tekrar çalıştırılabilir). 2026-12-07_onay_hatirlatma.sql'den SONRA çalıştırın.
-- Supabase › SQL Editor'de çalıştırılabilir.

BEGIN;

ALTER TABLE "Proof" ADD COLUMN IF NOT EXISTS "reminderCount" INTEGER NOT NULL DEFAULT 0;

-- Önceki sürümde gönderilmiş (tek) hatırlatmalar 1 sayılır
UPDATE "Proof" SET "reminderCount" = 1
WHERE "reminderSentAt" IS NOT NULL AND "reminderCount" = 0;

COMMIT;
