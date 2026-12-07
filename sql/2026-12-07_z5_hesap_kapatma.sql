-- KVKK: müşterinin hesabını kapatması. Kapatılan hesabın kapatılma zamanı
-- (User.deletedAt). Kişisel veriler uygulama tarafından silinir/anonimleşir.
-- prisma/migrations/20261207190000_user_deleted_at ile aynı; `pnpm build:deploy`
-- bunu zaten uygular, elle çalıştırmak da sorun çıkarmaz.
-- Mevcut veriye dokunmaz. Tekrar çalıştırılması güvenli.
-- Supabase › SQL Editor'de çalıştırılabilir.

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3);
