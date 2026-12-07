-- Tekrar çalıştırılması güvenli: SQL Supabase'de elle uygulanmış olsa da
-- `prisma migrate deploy` hata vermeden kaydı tamamlar.

-- AlterTable
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "termsAcceptedAt" TIMESTAMP(3);
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "termsVersion" TEXT;

-- Sitedeki ödeme adımından geçmiş eski siparişler sözleşmeyi onaylayarak
-- verildi (onay kutusu zorunluydu); onay anı sipariş anıdır. Tekliften
-- açılan siparişler müşteri onaylayana kadar boş kalır.
UPDATE "Order" SET "termsAcceptedAt" = "createdAt"
WHERE "termsAcceptedAt" IS NULL
  AND "id" NOT IN (SELECT "orderId" FROM "QuoteRequest" WHERE "orderId" IS NOT NULL);
