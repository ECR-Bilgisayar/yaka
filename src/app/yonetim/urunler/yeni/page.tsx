import Link from "next/link";

import { prisma } from "@/lib/prisma";
import { ProductForm } from "../_components/product-form";

export const metadata = { title: "Yeni ürün" };

export default async function NewProductPage() {
  const [options, count] = await Promise.all([
    prisma.option.findMany({
      orderBy: { sortOrder: "asc" },
      select: { id: true, label: true, code: true, _count: { select: { values: true } } },
    }),
    prisma.product.count(),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/yonetim/urunler" className="text-ink-muted text-sm hover:underline">
          ← Ürünler
        </Link>
        <h1 className="mt-2 text-2xl font-bold">Yeni ürün</h1>
        <p className="text-ink-muted mt-1 text-sm">
          Kaydettikten sonra fiyat kademelerini oluşturup tutarları girin.
        </p>
      </div>

      <ProductForm
        values={{
          name: "",
          slug: "",
          kind: "LANYARD",
          hookType: null,
          sizePrimary: "",
          sizeSecondary: "",
          summary: "",
          description: "",
          minQuantity: 50,
          quantityStep: 50,
          sortOrder: (count + 1) * 10,
          isActive: true,
          selectedOptionIds: [],
          optionalOptionIds: [],
        }}
        options={options.map((option) => ({
          id: option.id,
          label: option.label,
          code: option.code,
          valueCount: option._count.values,
        }))}
      />
    </div>
  );
}
