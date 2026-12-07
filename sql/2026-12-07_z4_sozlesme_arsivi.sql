-- Sözleşme arşivi: onaylanan mesafeli satış sözleşmesinin metni ve satıcı
-- bilgileri o anki haliyle saklanır, sipariş ona bağlanır (Order.termsSnapshotId).
-- Panelden metin değişse de her siparişin onayladığı metin kalır.
-- prisma/migrations/20261207180000_terms_snapshot ile aynı; `pnpm build:deploy`
-- bunu zaten uygular, elle çalıştırmak da sorun çıkarmaz.
-- Mevcut siparişlere dokunmaz (onları arşiv öncesi onay olarak gösterir).
-- Tekrar çalıştırılması güvenli. Supabase › SQL Editor'de çalıştırılabilir.

BEGIN;

CREATE TABLE IF NOT EXISTS "TermsSnapshot" (
    "id" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "seller" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TermsSnapshot_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "TermsSnapshot_hash_key" ON "TermsSnapshot"("hash");

ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "termsSnapshotId" TEXT;
CREATE INDEX IF NOT EXISTS "Order_termsSnapshotId_idx" ON "Order"("termsSnapshotId");

-- AddForeignKey (PostgreSQL'de ADD CONSTRAINT IF NOT EXISTS yok; varsa atla)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Order_termsSnapshotId_fkey') THEN
    ALTER TABLE "Order" ADD CONSTRAINT "Order_termsSnapshotId_fkey"
      FOREIGN KEY ("termsSnapshotId") REFERENCES "TermsSnapshot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

COMMIT;
