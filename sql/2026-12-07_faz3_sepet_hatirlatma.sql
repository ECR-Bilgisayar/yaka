-- Faz 3: terk edilen sepet hatırlatması
-- 1) Şema: Cart.reminderSentAt, User.remindersOptOut
--    (prisma/migrations/*_cart_reminders ile aynı; `pnpm build:deploy` bunu
--    zaten uygular, elle çalıştırmak da sorun çıkarmaz)
-- 2) Yönetim › Ayarlar › Sepet hatırlatma alanları — özellik KAPALI başlar.
-- Tekrar çalıştırılması güvenli. Supabase › SQL Editor'de çalıştırılabilir.

BEGIN;

ALTER TABLE "Cart" ADD COLUMN IF NOT EXISTS "reminderSentAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "remindersOptOut" BOOLEAN NOT NULL DEFAULT false;

INSERT INTO "Setting" ("key", "value", "label", "updatedAt") VALUES
  ('abandoned_cart_enabled',     'false'::jsonb, 'Terk edilen sepet hatırlatması açık', NOW()),
  ('abandoned_cart_delay_hours', '3'::jsonb,     'Sepete son dokunuştan kaç saat sonra hatırlatılsın', NOW())
ON CONFLICT ("key") DO NOTHING;

COMMIT;
