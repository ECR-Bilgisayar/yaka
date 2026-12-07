-- Baskı onayı hatırlatması: Proof.reminderSentAt
-- prisma/migrations/20261207130000_proof_reminder ile aynı; `pnpm build:deploy`
-- bunu zaten uygular, elle çalıştırmak da sorun çıkarmaz (tekrar çalıştırılabilir).
-- Supabase › SQL Editor'de çalıştırılabilir.

BEGIN;

ALTER TABLE "Proof" ADD COLUMN IF NOT EXISTS "reminderSentAt" TIMESTAMP(3);

COMMIT;
