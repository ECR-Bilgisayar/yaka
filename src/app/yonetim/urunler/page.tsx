import Link from "next/link";

import { prisma } from "@/lib/prisma";
import { formatPrintSize } from "@/lib/measure";
import { ProductRowActions } from "./_components/product-row-actions";

export const metadata = { title: "Ürünler" };

const KIND_LABEL: Record<string, string> = {
  LANYARD: "Yaka ipi",
  CARD: "Kart",
  SERVICE: "Hizmet",
};

export default async function ProductsPage() {
  const products = await prisma.product.findMany({
    orderBy: { sortOrder: "asc" },
    include: {
      options: { include: { option: true }, orderBy: { sortOrder: "asc" } },
      priceTiers: { select: { unitPrice: true } },
      _count: { select: { orderItems: true } },
    },
  });

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Ürünler</h1>
          <p className="text-ink-muted mt-1 max-w-2xl text-sm">
            Satıştaki her ürün buradan yönetilir. Fiyatlar{" "}
            <Link href="/yonetim/fiyatlar" className="text-flame-600 underline">
              Fiyatlar
            </Link>
            , seçenek grupları{" "}
            <Link href="/yonetim/secenekler" className="text-flame-600 underline">
              Seçenekler
            </Link>{" "}
            ekranından.
          </p>
        </div>
        <Link href="/yonetim/urunler/yeni" className="btn btn-primary">
          + Yeni ürün
        </Link>
      </header>

      <div className="grid gap-3 md:grid-cols-2">
        {products.map((product) => {
          const pricedTiers = product.priceTiers.filter((tier) => Number(tier.unitPrice) > 0).length;
          return (
            <article key={product.id} className="panel px-4 py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate font-semibold">{product.name}</h2>
                  <p className="text-ink-muted spec mt-0.5 text-sm">
                    {formatPrintSize(product.kind, product.printWidthMm, product.printHeightMm)}
                    {" · min "}
                    {product.minQuantity} adet
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="badge">{KIND_LABEL[product.kind] ?? product.kind}</span>
                  {!product.isActive && <span className="badge">pasif</span>}
                </div>
              </div>

              {product.summary && (
                <p className="text-ink-soft mt-2 line-clamp-2 text-sm">{product.summary}</p>
              )}

              <div className="mt-3 flex flex-wrap gap-1.5">
                {product.options.map((link) => (
                  <span key={link.id} className="badge">
                    {link.option.label}
                    {!link.isRequired && " (ops.)"}
                  </span>
                ))}
                {product.options.length === 0 && (
                  <span className="text-ink-muted text-sm">Seçenek bağlanmamış</span>
                )}
              </div>

              <div className="border-line-soft mt-4 flex items-center justify-between border-t pt-3">
                <p className="text-ink-muted spec text-xs">
                  {product.priceTiers.length} kademe · {pricedTiers} fiyatlı ·{" "}
                  {product._count.orderItems} sipariş
                </p>
                <div className="flex items-center gap-3">
                  <Link
                    href={`/yonetim/urunler/${product.id}`}
                    className="text-ink-soft text-sm hover:underline"
                  >
                    Düzenle
                  </Link>
                  <ProductRowActions
                    productId={product.id}
                    productName={product.name}
                    hasOrders={product._count.orderItems > 0}
                    tierCount={product.priceTiers.length}
                  />
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {products.length === 0 && (
        <div className="panel px-4 py-12 text-center">
          <p className="text-ink-muted text-sm">Henüz ürün yok.</p>
          <Link href="/yonetim/urunler/yeni" className="btn btn-primary mt-4">
            İlk ürünü ekle
          </Link>
        </div>
      )}
    </div>
  );
}
