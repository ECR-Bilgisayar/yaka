-- Tekrar çalıştırılması güvenli: SQL Supabase'de elle uygulanmış olsa da
-- `prisma migrate deploy` hata vermeden kaydı tamamlar.

-- AlterEnum
ALTER TYPE "UploadKind" ADD VALUE IF NOT EXISTS 'INVOICE';

CREATE TABLE IF NOT EXISTS "Invoice" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "uploadId" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL,
    "note" TEXT,
    "emailedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "Invoice_orderId_idx" ON "Invoice"("orderId");

-- AddForeignKey (PostgreSQL'de ADD CONSTRAINT IF NOT EXISTS yok; varsa atla)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Invoice_orderId_fkey') THEN
    ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_orderId_fkey"
      FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Invoice_uploadId_fkey') THEN
    ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_uploadId_fkey"
      FOREIGN KEY ("uploadId") REFERENCES "Upload"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
