import Link from "next/link";

import { prisma } from "@/lib/prisma";
import { formatPrintSize } from "@/lib/measure";

export const metadata = { title: "Ürünler & Seçenekler" };

const KIND_LABEL: Record<string, string> = {
  LANYARD: "Yaka ipi",
  CARD: "Kart",
  SERVICE: "Hizmet",
};

export default async function ProductsPage() {
  const [products, options] = await Promise.all([
    prisma.product.findMany({
      orderBy: { sortOrder: "asc" },
      include: {
        options: { include: { option: true }, orderBy: { sortOrder: "asc" } },
        _count: { select: { priceTiers: true } },
      },
    }),
    prisma.option.findMany({
      orderBy: { sortOrder: "asc" },
      include: { _count: { select: { values: true, products: true } } },
    }),
  ]);

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-bold">Ürünler & Seçenekler</h1>
        <p className="text-ink-muted mt-1 max-w-2xl text-sm">
          Bir seçeneği hangi ürünlerin kullandığı buradan görülür. Fiyat farkları{" "}
          <Link href="/yonetim/fiyatlar" className="text-flame-600 underline">
            Fiyatlar
          </Link>{" "}
          ekranından girilir.
        </p>
      </header>

      <section className="grid gap-3 md:grid-cols-2">
        {products.map((product) => (
          <article key={product.id} className="panel px-4 py-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">{product.name}</h2>
                <p className="text-ink-muted spec mt-0.5 text-sm">
                  {formatPrintSize(product.kind, product.printWidthMm, product.printHeightMm)}
                  {" · min "}
                  {product.minQuantity} adet
                </p>
              </div>
              <span className="badge">{KIND_LABEL[product.kind] ?? product.kind}</span>
            </div>

            {product.summary && (
              <p className="text-ink-soft mt-2 text-sm">{product.summary}</p>
            )}

            <div className="mt-3 flex flex-wrap gap-1.5">
              {product.options.map((productOption) => (
                <span key={productOption.id} className="badge">
                  {productOption.option.label}
                  {!productOption.isRequired && " (opsiyonel)"}
                </span>
              ))}
            </div>

            <p className="text-ink-muted mt-3 text-xs">
              {product._count.priceTiers} fiyat kademesi tanımlı
            </p>
          </article>
        ))}
      </section>

      <section className="panel overflow-hidden">
        <h2 className="border-line border-b px-4 py-3 text-base font-semibold">Seçenek grupları</h2>
        <div className="divide-line-soft divide-y">
          {options.map((option) => (
            <div key={option.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="font-medium">{option.label}</p>
                {option.helpText && (
                  <p className="text-ink-muted mt-0.5 text-sm">{option.helpText}</p>
                )}
              </div>
              <div className="flex shrink-0 gap-1.5">
                <span className="badge spec">{option._count.values} değer</span>
                <span className="badge spec">{option._count.products} ürün</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
