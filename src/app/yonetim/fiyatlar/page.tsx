import { prisma } from "@/lib/prisma";
import { formatPrintSize } from "@/lib/measure";
import { PriceEditor, type ProductPricing, type OptionPricing } from "./_components/price-editor";

export const metadata = { title: "Fiyatlar" };

export default async function PricesPage() {
  const [products, options] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        name: true,
        kind: true,
        minQuantity: true,
        printWidthMm: true,
        printHeightMm: true,
        priceTiers: {
          orderBy: { minQuantity: "asc" },
          select: { id: true, minQuantity: true, maxQuantity: true, unitPrice: true, requiresQuote: true },
        },
      },
    }),
    prisma.option.findMany({
      orderBy: { sortOrder: "asc" },
      select: {
        id: true,
        code: true,
        label: true,
        inputType: true,
        values: {
          orderBy: { sortOrder: "asc" },
          select: { id: true, label: true, unitPriceDelta: true, setupFee: true },
        },
      },
    }),
  ]);

  const productData: ProductPricing[] = products.map((product) => ({
    id: product.id,
    name: product.name,
    kind: product.kind,
    minQuantity: product.minQuantity,
    sizeLabel: formatPrintSize(product.kind, product.printWidthMm, product.printHeightMm),
    tiers: product.priceTiers.map((tier) => ({
      id: tier.id,
      minQuantity: tier.minQuantity,
      maxQuantity: tier.maxQuantity,
      unitPrice: Number(tier.unitPrice),
      requiresQuote: tier.requiresQuote,
    })),
  }));

  const optionData: OptionPricing[] = options.map((option) => ({
    id: option.id,
    code: option.code,
    label: option.label,
    inputType: option.inputType,
    values: option.values.map((value) => ({
      id: value.id,
      label: value.label,
      unitPriceDelta: Number(value.unitPriceDelta),
      setupFee: Number(value.setupFee),
    })),
  }));

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-bold">Fiyatlar</h1>
        <p className="text-ink-muted mt-1 max-w-2xl text-sm">
          Birim fiyatlar adet kademesine göre belirlenir. Seçenek farkları (tek/çift kanca,
          tek/çift yüz baskı, aksesuar) bu birim fiyatın üzerine eklenir. Tutarı boş bıraktığınız
          kademede site fiyat göstermez, müşteriyi teklif formuna yönlendirir.
        </p>
      </header>

      <PriceEditor products={productData} options={optionData} />
    </div>
  );
}
