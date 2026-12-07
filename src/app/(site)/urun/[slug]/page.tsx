import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { loadSettings, taxRate, readBoolean, readNumber } from "@/lib/settings";
import { EXPRESS_VALUE, PRODUCTION_SPEED_OPTION } from "@/lib/production";
import { formatPrintSize } from "@/lib/measure";
import { SITE_NAME, jsonLd, siteUrl } from "@/lib/site";
import { ProductGallery } from "@/components/product-gallery";
import { TrackOnMount } from "@/components/analytics";
import { Configurator, type ConfiguratorProduct } from "./_components/configurator";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await prisma.product.findUnique({
    where: { slug },
    select: { name: true, summary: true, isActive: true },
  });

  if (!product?.isActive) return { title: "Ürün bulunamadı", robots: { index: false } };
  const path = `/urun/${slug}`;
  return {
    title: product.name,
    description: product.summary ?? undefined,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      url: path,
      title: `${product.name} · ${SITE_NAME}`,
      description: product.summary ?? undefined,
    },
  };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  const [product, settings, user, templates] = await Promise.all([
    prisma.product.findUnique({
      where: { slug },
      include: {
        priceTiers: { orderBy: { minQuantity: "asc" } },
        images: {
          orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
          select: { url: true, alt: true },
        },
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
    // Tek etkin değeri kalan ücretsiz seçenek (ör. ekspres kapalıyken üretim
    // süresi) seçim sunmuyor; gösterilmez
    options: product.options
      .filter(
        (link) =>
          link.option.values.length > 1 ||
          // Tek değer ücretliyse gösterilir: gizlenirse fiyata yansımazdı
          link.option.values.some(
            (value) => Number(value.unitPriceDelta) > 0 || Number(value.setupFee) > 0,
          ),
      )
      .map((link) => ({
        id: link.option.id,
        code: link.option.code,
        label: link.option.label,
        inputType: link.option.inputType,
        helpText: link.option.helpText,
        isRequired: link.isRequired,
        values: link.option.values.map((value) => ({
          id: value.id,
          code: value.code,
          label: productionSpeedLabel(link.option.code, value.code, value.label, settings),
          unitPriceDelta: Number(value.unitPriceDelta),
          setupFee: Number(value.setupFee),
          isDefault: value.isDefault,
        })),
      })),
  };

  // Arama sonuçlarında fiyat aralığı — yalnızca sitede gösterilen fiyatlar
  const visiblePrices = product.priceTiers
    .filter((tier) => !tier.requiresQuote && Number(tier.unitPrice) > 0)
    .map((tier) => Number(tier.unitPrice));
  const productLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    url: siteUrl(`/urun/${product.slug}`),
    ...(product.summary || product.description
      ? { description: product.summary ?? product.description }
      : {}),
    ...(product.images.length > 0
      ? { image: product.images.map((image) => new URL(image.url, siteUrl("/")).toString()) }
      : {}),
    brand: { "@type": "Brand", name: SITE_NAME },
    ...(visiblePrices.length > 0
      ? {
          offers: {
            "@type": "AggregateOffer",
            priceCurrency: "TRY",
            lowPrice: Math.min(...visiblePrices).toFixed(2),
            highPrice: Math.max(...visiblePrices).toFixed(2),
            offerCount: visiblePrices.length,
            availability: "https://schema.org/InStock",
            url: siteUrl(`/urun/${product.slug}`),
          },
        }
      : {}),
  };

  return (
    <div className="shell py-8 lg:py-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(productLd) }} />
      <TrackOnMount
        event={{
          name: "view_item",
          params: {
            currency: "TRY",
            ...(visiblePrices.length > 0 ? { value: Math.min(...visiblePrices) } : {}),
            items: [
              { item_id: product.slug, item_name: product.name, item_category: product.kind },
            ],
          },
        }}
      />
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
          quoteAboveQuantity={readNumber(settings, "quote_threshold_quantity")}
          pricesIncludeTax={readBoolean(settings, "prices_include_tax", false)}
          discountRate={
            customer?.discountRate === null ? null : Number(customer?.discountRate ?? 0) || null
          }
          productionDays={readNumber(settings, "production_days")}
          isLoggedIn={Boolean(user)}
          templates={templates}
        />
      </div>

      {(product.images.length > 0 || product.description) && (
        <div className="mt-10 grid items-start gap-8 lg:grid-cols-2">
          {product.images.length > 0 && (
            <section>
              <h2 className="mb-3 text-lg font-semibold">Üretimden görüntüler</h2>
              <ProductGallery images={product.images} productName={product.name} />
            </section>
          )}
          {product.description && (
            <section className="panel px-5 py-5">
              <h2 className="text-lg font-semibold">Ürün detayı</h2>
              <p className="text-ink-soft mt-2 whitespace-pre-line">{product.description}</p>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

/** Üretim süresi seçeneğinde süre etikete eklenir: "Ekspres · 2 iş günü" */
function productionSpeedLabel(
  optionCode: string,
  valueCode: string,
  label: string,
  settings: Record<string, unknown>,
) {
  if (optionCode !== PRODUCTION_SPEED_OPTION) return label;
  const days = readNumber(
    settings,
    valueCode === EXPRESS_VALUE ? "express_production_days" : "production_days",
  );
  return days ? `${label} · ${days} iş günü` : label;
}
