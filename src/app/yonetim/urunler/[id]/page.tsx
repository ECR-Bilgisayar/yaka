import Link from "next/link";
import { notFound } from "next/navigation";

import { prisma } from "@/lib/prisma";
import { ProductForm } from "../_components/product-form";
import { ProductImages } from "../_components/product-images";

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const [product, options] = await Promise.all([
    prisma.product.findUnique({
      where: { id },
      include: {
        options: true,
        images: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] },
      },
    }),
    prisma.option.findMany({
      orderBy: { sortOrder: "asc" },
      select: { id: true, label: true, code: true, _count: { select: { values: true } } },
    }),
  ]);

  if (!product) notFound();

  // Ölçü formda ürünün doğal biriminde gösterilir: yaka ipi cm, kart mm
  const primary = product.printWidthMm === null ? "" : Number(product.printWidthMm);
  const sizePrimary =
    primary === "" ? "" : String(product.kind === "LANYARD" ? primary / 10 : primary);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/yonetim/urunler" className="text-ink-muted text-sm hover:underline">
          ← Ürünler
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">{product.name}</h1>
          <Link href="/yonetim/fiyatlar" className="btn btn-ghost px-3 py-1.5 text-sm">
            Fiyatları düzenle
          </Link>
        </div>
      </div>

      <ProductForm
        values={{
          id: product.id,
          name: product.name,
          slug: product.slug,
          kind: product.kind,
          hookType: product.hookType,
          sizePrimary,
          sizeSecondary:
            product.printHeightMm === null ? "" : String(Number(product.printHeightMm)),
          summary: product.summary ?? "",
          description: product.description ?? "",
          minQuantity: product.minQuantity,
          quantityStep: product.quantityStep,
          sortOrder: product.sortOrder,
          isActive: product.isActive,
          selectedOptionIds: product.options.map((link) => link.optionId),
          optionalOptionIds: product.options
            .filter((link) => !link.isRequired)
            .map((link) => link.optionId),
        }}
        options={options.map((option) => ({
          id: option.id,
          label: option.label,
          code: option.code,
          valueCount: option._count.values,
        }))}
      />

      <ProductImages
        productId={product.id}
        productName={product.name}
        images={product.images.map((image) => ({ id: image.id, url: image.url, alt: image.alt }))}
      />
    </div>
  );
}
