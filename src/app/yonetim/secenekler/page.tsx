import Link from "next/link";

import { prisma } from "@/lib/prisma";
import { OptionManager, type OptionGroup } from "./_components/option-manager";

export const metadata = { title: "Seçenekler" };

export default async function OptionsPage() {
  const options = await prisma.option.findMany({
    orderBy: { sortOrder: "asc" },
    include: {
      values: { orderBy: { sortOrder: "asc" } },
      products: { include: { product: { select: { name: true } } } },
    },
  });

  const groups: OptionGroup[] = options.map((option) => ({
    id: option.id,
    code: option.code,
    label: option.label,
    inputType: option.inputType,
    helpText: option.helpText,
    sortOrder: option.sortOrder,
    usedBy: option.products.map((link) => link.product.name),
    values: option.values.map((value) => ({
      id: value.id,
      code: value.code,
      label: value.label,
      unitPriceDelta: Number(value.unitPriceDelta),
      setupFee: Number(value.setupFee),
      isDefault: value.isDefault,
      isActive: value.isActive,
      sortOrder: value.sortOrder,
    })),
  }));

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Seçenekler</h1>
        <p className="text-ink-muted mt-1 max-w-2xl text-sm">
          İp genişliği, baskı tekniği, aksesuar, yaka poşeti — müşterinin sipariş sırasında
          seçeceği her şey burada tanımlanır. Bir grubu bir ürüne bağlamak için{" "}
          <Link href="/yonetim/urunler" className="text-flame-600 underline">
            Ürünler
          </Link>{" "}
          ekranını kullanın.
        </p>
      </header>

      <OptionManager groups={groups} />
    </div>
  );
}
