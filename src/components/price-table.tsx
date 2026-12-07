import Link from "next/link";

import { formatLira } from "@/lib/money";

export type PriceTableProduct = {
  slug: string;
  name: string;
  sizeLabel: string | null;
  tiers: Array<{
    minQuantity: number;
    maxQuantity: number | null;
    unitPrice: number;
    requiresQuote: boolean;
  }>;
};

function rangeLabel(min: number, max: number | null) {
  const fmt = (value: number) => value.toLocaleString("tr-TR");
  return max === null ? `${fmt(min)}+ adet` : `${fmt(min)} – ${fmt(max)} adet`;
}

/**
 * Kademeli fiyat tablosu — fiyatlar panelden, canlı.
 * Fiyatı girilmemiş ya da teklife ayrılmış kademe "Teklif alın" olarak
 * görünür; hiçbir üründe fiyat yoksa tablo çizilmez (çağıran taraf teklif
 * çağrısı gösterir).
 */
export function PriceTable({
  products,
  taxRate,
  pricesIncludeTax = false,
  quoteAboveQuantity = null,
}: {
  products: PriceTableProduct[];
  taxRate: number;
  /** Panel: birim fiyatlar KDV dahil gösterilsin */
  pricesIncludeTax?: boolean;
  /** Panel: bu adedin üstü teklif formuna yönlendirilir */
  quoteAboveQuantity?: number | null;
}) {
  const withPrices = products.filter((product) =>
    product.tiers.some((tier) => !tier.requiresQuote && tier.unitPrice > 0),
  );
  if (withPrices.length === 0) return null;

  return (
    <div>
      <div className="grid gap-4 md:grid-cols-2">
        {withPrices.map((product) => (
          <div key={product.slug} className="panel overflow-hidden">
            <div className="border-line flex items-baseline justify-between gap-3 border-b px-5 py-4">
              <h3 className="text-xl">{product.name}</h3>
              {product.sizeLabel && <span className="badge spec">{product.sizeLabel}</span>}
            </div>
            <table className="w-full text-sm">
              <caption className="sr-only">{product.name} adet kademeli birim fiyatları</caption>
              <thead>
                <tr className="text-ink-muted text-left text-xs">
                  <th scope="col" className="px-5 pt-3 pb-1 font-medium">
                    Adet
                  </th>
                  <th scope="col" className="px-5 pt-3 pb-1 text-right font-medium">
                    Birim fiyat
                  </th>
                </tr>
              </thead>
              <tbody>
                {product.tiers.map((tier) => {
                  const priced =
                    !tier.requiresQuote &&
                    tier.unitPrice > 0 &&
                    !(quoteAboveQuantity && tier.minQuantity > quoteAboveQuantity);
                  return (
                    <tr key={tier.minQuantity} className="border-line-soft border-t">
                      <td className="spec px-5 py-2.5">
                        {rangeLabel(tier.minQuantity, tier.maxQuantity)}
                      </td>
                      <td className="px-5 py-2.5 text-right">
                        {priced ? (
                          <span className="spec text-ink font-medium">
                            {formatLira(
                              pricesIncludeTax
                                ? tier.unitPrice * (1 + taxRate / 100)
                                : tier.unitPrice,
                            )}
                          </span>
                        ) : (
                          <Link href="/teklif" className="text-flame-600 hover:underline">
                            Teklif alın
                          </Link>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="border-line-soft border-t px-5 py-3">
              <Link
                href={`/urun/${product.slug}`}
                className="text-flame-600 text-sm font-medium hover:underline"
              >
                Seçenekleri gör, fiyat hesapla →
              </Link>
            </div>
          </div>
        ))}
      </div>
      <p className="text-ink-muted mt-3 text-xs">
        Fiyatlar adet başına,{" "}
        {pricesIncludeTax ? `KDV dahildir (KDV %${taxRate}).` : `KDV hariçtir (KDV %${taxRate}).`} İp genişliği, baskı yüzü ve aksesuar
        seçimine göre adet başına fark eklenebilir; kesin tutarı ürün sayfasında görürsünüz.
      </p>
    </div>
  );
}
