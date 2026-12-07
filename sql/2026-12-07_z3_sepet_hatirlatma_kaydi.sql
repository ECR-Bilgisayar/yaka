-- Sepet hatırlatma kaydı: gönderilen her hatırlatma, sepet tutarı, e-postadaki
-- bağlantıyla dönüş ve sonrasında verilen sipariş (Raporlar ekranı için).
-- prisma/migrations/20261207170000_cart_reminder_log ile aynı; `pnpm build:deploy`
-- bunu zaten uygular, elle çalıştırmak da sorun çıkarmaz.
-- Yeni tablo ekler, mevcut veriye dokunmaz. Tekrar çalıştırılması güvenli.
-- Supabase › SQL Editor'de çalıştırılabilir.

BEGIN;

CREATE TABLE IF NOT EXISTS "CartReminder" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "delivered" BOOLEAN NOT NULL DEFAULT false,
    "itemCount" INTEGER NOT NULL,
    "cartTotal" DECIMAL(12,2),
    "clickedAt" TIMESTAMP(3),
    "orderId" TEXT,
    "convertedAt" TIMESTAMP(3),

    CONSTRAINT "CartReminder_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CartReminder_orderId_key" ON "CartReminder"("orderId");
CREATE INDEX IF NOT EXISTS "CartReminder_sentAt_idx" ON "CartReminder"("sentAt");
CREATE INDEX IF NOT EXISTS "CartReminder_userId_sentAt_idx" ON "CartReminder"("userId", "sentAt");

-- AddForeignKey (PostgreSQL'de ADD CONSTRAINT IF NOT EXISTS yok; varsa atla)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CartReminder_userId_fkey') THEN
    ALTER TABLE "CartReminder" ADD CONSTRAINT "CartReminder_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CartReminder_orderId_fkey') THEN
    ALTER TABLE "CartReminder" ADD CONSTRAINT "CartReminder_orderId_fkey"
      FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

COMMIT;
