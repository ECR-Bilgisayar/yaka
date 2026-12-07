-- Tekrar çalıştırılması güvenli (IF NOT EXISTS): SQL Supabase'de elle uygulanmış
-- olsa da `prisma migrate deploy` hata vermeden kaydı tamamlar.

-- CreateTable
CREATE TABLE IF NOT EXISTS "LandingPage" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "heading" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "intro" TEXT NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "productKind" "ProductKind",
    "showPriceTable" BOOLEAN NOT NULL DEFAULT true,
    "faqs" JSONB NOT NULL DEFAULT '[]',
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LandingPage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "LandingPage_slug_key" ON "LandingPage"("slug");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "LandingPage_isActive_sortOrder_idx" ON "LandingPage"("isActive", "sortOrder");
