import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { loadSettings, taxRate, readNumber } from "@/lib/settings";
import { formatPrintSize } from "@/lib/measure";
import { Configurator, type ConfiguratorProduct } from "./_components/configurator";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await prisma.product.findUnique({
    where: { slug },
    select: { name: true, summary: true },
  });

  if (!product) return { title: "Ürün bulunamadı" };
  return { title: product.name, description: product.summary ?? undefined };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  const [product, settings, user, templates] = await Promise.all([
    prisma.product.findUnique({
      where: { slug },
      include: {
        priceTiers: { orderBy: { minQuantity: "asc" } },
        options: {
          orderBy: { sortOrder: "asc" },
          include: {
            option: {
              include: {
                values: { where: { isActive: true }, orderBy: { sortOrder: "asc" } },
              },
            },
          },
        },
      },
    }),
    loadSettings(),
    getCurrentUser(),
    prisma.downloadableFile.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      select: { id: true, title: true, fileUrl: true, fileFormat: true, sizeLabel: true },
    }),
  ]);

  if (!product || !product.isActive) notFound();

  const customer = user
    ? await prisma.user.findUnique({
        where: { id: user.id },
        select: { discountRate: true },
      })
    : null;

  const data: ConfiguratorProduct = {
    id: product.id,
    slug: product.slug,
    name: product.name,
    kind: product.kind,
    summary: product.summary,
    description: product.description,
    sizeLabel: formatPrintSize(product.kind, product.printWidthMm, product.printHeightMm),
    printWidthMm: product.printWidthMm === null ? null : Number(product.printWidthMm),
    printHeightMm: product.printHeightMm === null ? null : Number(product.printHeightMm),
    minQuantity: product.minQuantity,
    quantityStep: product.quantityStep,
    tiers: product.priceTiers.map((tier) => ({
      minQuantity: tier.minQuantity,
      maxQuantity: tier.maxQuantity,
      unitPrice: Number(tier.unitPrice),
      requiresQuote: tier.requiresQuote,
    })),
    options: product.options.map((link) => ({
      id: link.option.id,
      code: link.option.code,
      label: link.option.label,
      inputType: link.option.inputType,
      helpText: link.option.helpText,
      isRequired: link.isRequired,
      values: link.option.values.map((value) => ({
        id: value.id,
        code: value.code,
        label: value.label,
        unitPriceDelta: Number(value.unitPriceDelta),
        setupFee: Number(value.setupFee),
        isDefault: value.isDefault,
      })),
    })),
  };

  return (
    <div className="shell py-8 lg:py-12">
      <Link href="/" className="text-ink-muted text-sm hover:underline">
        ← Ürünler
      </Link>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-bold">{product.name}</h1>
        {data.sizeLabel && <span className="badge spec">{data.sizeLabel}</span>}
        <span className="badge spec">min {product.minQuantity} adet</span>
      </div>
      {product.summary && <p className="text-ink-soft mt-2 max-w-2xl">{product.summary}</p>}

      <div className="mt-8">
        <Configurator
          product={data}
          taxRate={taxRate(settings)}
          discountRate={customer?.discountRate === null ? null : Number(customer?.discountRate ?? 0) || null}
          productionDays={readNumber(settings, "production_days")}
          isLoggedIn={Boolean(user)}
          templates={templates}
        />
      </div>

      {product.description && (
        <section className="panel mt-8 max-w-3xl px-5 py-5">
          <h2 className="text-lg font-semibold">Ürün detayı</h2>
          <p className="text-ink-soft mt-2 whitespace-pre-line">{product.description}</p>
        </section>
      )}
    </div>
  );
}
