-- Teklifi siparişe çevirme: QuoteRequest.orderId (teklif ↔ sipariş bağlantısı)
-- prisma/migrations/20261207120000_quote_order ile aynı; `pnpm build:deploy`
-- bunu zaten uygular, elle çalıştırmak da sorun çıkarmaz (tekrar çalıştırılabilir).
-- Supabase › SQL Editor'de çalıştırılabilir.

BEGIN;

-- AlterTable
ALTER TABLE "QuoteRequest" ADD COLUMN IF NOT EXISTS "orderId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "QuoteRequest_orderId_key" ON "QuoteRequest"("orderId");

-- AddForeignKey (PostgreSQL'de ADD CONSTRAINT IF NOT EXISTS yok; varsa atla)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'QuoteRequest_orderId_fkey') THEN
    ALTER TABLE "QuoteRequest" ADD CONSTRAINT "QuoteRequest_orderId_fkey"
      FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

COMMIT;
