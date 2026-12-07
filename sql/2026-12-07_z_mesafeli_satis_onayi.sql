-- Mesafeli satış sözleşmesi onayı: Order.termsAcceptedAt, Order.termsVersion
-- prisma/migrations/20261207150000_order_terms ile aynı; `pnpm build:deploy`
-- bunu zaten uygular, elle çalıştırmak da sorun çıkarmaz (tekrar çalıştırılabilir).
-- 2026-12-07_teklif_siparis.sql'den SONRA çalıştırın (QuoteRequest.orderId'ye bakar).
-- Supabase › SQL Editor'de çalıştırılabilir.

BEGIN;

-- AlterTable
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "termsAcceptedAt" TIMESTAMP(3);
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "termsVersion" TEXT;

-- Sitedeki ödeme adımından geçmiş eski siparişler sözleşmeyi onaylayarak
-- verildi (onay kutusu zorunluydu); onay anı sipariş anıdır. Tekliften
-- açılan siparişler müşteri onaylayana kadar boş kalır.
UPDATE "Order" SET "termsAcceptedAt" = "createdAt"
WHERE "termsAcceptedAt" IS NULL
  AND "id" NOT IN (SELECT "orderId" FROM "QuoteRequest" WHERE "orderId" IS NOT NULL);

COMMIT;
