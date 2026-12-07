import Link from "next/link";

import { prisma } from "@/lib/prisma";
import { formatPrintSize } from "@/lib/measure";
import { loadSettings, readBoolean, readNumber, taxRate } from "@/lib/settings";
import { parseBody, parseFaqs } from "@/lib/landing";
import { SITE_NAME, jsonLd, siteUrl } from "@/lib/site";
import { PriceTable } from "@/components/price-table";
import { RichText } from "@/components/rich-text";
import type { LandingPage } from "@/generated/prisma/client";

/**
 * Arama motoru açılış sayfası. Metin panelden; fiyat, ürün, adet ve süre
 * bilgileri canlı veriden — sayfada elle yazılmış rakam bulunmasın ki fiyat
 * değişince eskimiş bilgi kalmasın.
 */
export async function LandingView({ page }: { page: LandingPage }) {
  const [products, settings, related] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true, ...(page.productKind ? { kind: page.productKind } : {}) },
      orderBy: { sortOrder: "asc" },
      include: {
        priceTiers: { orderBy: { minQuantity: "asc" } },
        images: {
          orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
          take: 1,
          select: { url: true, alt: true },
        },
      },
    }),
    loadSettings([
      "min_order_quantity",
      "production_days",
      "tax_rate",
      "prices_include_tax",
      "quote_threshold_quantity",
    ]),
    prisma.landingPage.findMany({
      where: { isActive: true, id: { not: page.id } },
      orderBy: { sortOrder: "asc" },
      select: { slug: true, heading: true },
      take: 6,
    }),
  ]);

  const minQuantity = readNumber(settings, "min_order_quantity") ?? 50;
  const productionDays = readNumber(settings, "production_days");
  const blocks = parseBody(page.body);
  const faqs = parseFaqs(page.faqs);
  const primary = products[0];

  const priceProducts = products.map((product) => ({
    slug: product.slug,
    name: product.name,
    sizeLabel: formatPrintSize(product.kind, product.printWidthMm, product.printHeightMm),
    tiers: product.priceTiers.map((tier) => ({
      minQuantity: tier.minQuantity,
      maxQuantity: tier.maxQuantity,
      unitPrice: Number(tier.unitPrice),
      requiresQuote: tier.requiresQuote,
    })),
  }));
  const hasPrices = priceProducts.some((product) =>
    product.tiers.some((tier) => !tier.requiresQuote && tier.unitPrice > 0),
  );

  const structured = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: SITE_NAME, item: siteUrl("/") },
        { "@type": "ListItem", position: 2, name: page.heading, item: siteUrl(`/${page.slug}`) },
      ],
    },
    ...(faqs.length > 0
      ? [
          {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: faqs.map((faq) => ({
              "@type": "Question",
              name: faq.question,
              acceptedAnswer: { "@type": "Answer", text: faq.answer },
            })),
          },
        ]
      : []),
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structured) }} />

      {/* ------------------------------------------------------------ giriş */}
      <section className="shell py-12 lg:py-16">
        <nav aria-label="Konum" className="text-ink-muted text-sm">
          <Link href="/" className="hover:underline">
            Ana sayfa
          </Link>
          <span aria-hidden> / </span>
          <span className="text-ink-soft">{page.heading}</span>
        </nav>

        <h1 className="display-lg mt-6 max-w-3xl">{page.heading}</h1>
        <p className="lede mt-6 max-w-2xl whitespace-pre-line">{page.intro}</p>

        <div className="mt-8 flex flex-wrap gap-3">
          {primary && (
            <Link href={`/urun/${primary.slug}`} className="btn btn-primary">
              Tasarımını yükle, fiyatı gör
            </Link>
          )}
          <Link href="/teklif" className="btn btn-ghost">
            Teklif iste
          </Link>
        </div>

        <dl className="border-line mt-10 grid max-w-lg grid-cols-2 border-t pt-5">
          <div>
            <dt className="text-ink-muted text-xs">En az sipariş</dt>
            <dd className="spec text-ink mt-1 text-2xl">{minQuantity} adet</dd>
          </div>
          {productionDays && (
            <div>
              <dt className="text-ink-muted text-xs">Üretim süresi</dt>
              <dd className="spec text-ink mt-1 text-2xl">{productionDays} iş günü</dd>
            </div>
          )}
        </dl>
      </section>

      {/* ------------------------------------------------------- fiyatlar */}
      {page.showPriceTable && (
        <section className="border-line border-t py-14">
          <div className="shell">
            <h2 className="text-3xl">Adet kademeli fiyatlar</h2>
            {hasPrices ? (
              <div className="mt-6">
                <PriceTable
              products={priceProducts}
              taxRate={taxRate(settings)}
              pricesIncludeTax={readBoolean(settings, "prices_include_tax", false)}
              quoteAboveQuantity={readNumber(settings, "quote_threshold_quantity")}
            />
              </div>
            ) : (
              <div className="panel mt-6 max-w-2xl px-5 py-5">
                <p className="text-ink-soft">
                  Fiyatlarımız adet, ip genişliği ve baskı seçeneklerine göre değişiyor. Adedinizi
                  ve tasarımınızı iletin, size özel fiyat teklifimizi gönderelim.
                </p>
                <Link href="/teklif" className="btn btn-primary mt-4">
                  Fiyat teklifi al
                </Link>
              </div>
            )}
          </div>
        </section>
      )}

      {/* --------------------------------------------------------- ürünler */}
      {products.length > 0 && (
        <section className="border-line border-t py-14">
          <div className="shell">
            <h2 className="text-3xl">Ürünler</h2>
            <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {products.map((product) => {
                const cover = product.images[0];
                const size = formatPrintSize(
                  product.kind,
                  product.printWidthMm,
                  product.printHeightMm,
                );
                return (
                  <li key={product.id}>
                    <Link
                      href={`/urun/${product.slug}`}
                      className="panel lift group block h-full overflow-hidden"
                    >
                      {cover && (
                        // eslint-disable-next-line @next/next/no-img-element -- depolama adresi
                        <img
                          src={cover.url}
                          alt={cover.alt ?? product.name}
                          loading="lazy"
                          className="border-line aspect-[4/3] w-full border-b object-cover"
                        />
                      )}
                      <div className="px-4 py-4">
                        <h3 className="text-lg">{product.name}</h3>
                        {size && <p className="text-ink-muted spec mt-1 text-xs">{size}</p>}
                        {product.summary && (
                          <p className="text-ink-soft mt-2 text-sm">{product.summary}</p>
                        )}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      )}

      {/* ----------------------------------------------------------- metin */}
      {blocks.length > 0 && (
        <section className="border-line border-t py-14">
          <div className="shell max-w-3xl">
            <RichText blocks={blocks} />
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------- sss */}
      {faqs.length > 0 && (
        <section className="border-line border-t py-14">
          <div className="shell max-w-3xl">
            <h2 className="text-3xl">Sık sorulanlar</h2>
            <div className="border-line mt-6 border-t">
              {faqs.map((faq, index) => (
                <details key={index} className="border-line group border-b">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4">
                    <span className="font-medium">{faq.question}</span>
                    <span className="text-flame-500 shrink-0 text-xl transition-transform group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <p className="text-ink-soft pb-4 leading-relaxed whitespace-pre-line">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ----------------------------------------------------- çağrı + bağ */}
      <section className="bg-ink text-paper py-14">
        <div className="shell flex flex-wrap items-center justify-between gap-6">
          <div>
            <h2 className="text-3xl">Tasarımınız hazır mı?</h2>
            <p className="text-paper/70 mt-2 max-w-xl">
              Dosyanızı yükleyin, baskı öncesi onay görselinizi gönderelim. Onayınız olmadan üretime
              başlamıyoruz.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            {primary && (
              <Link href={`/urun/${primary.slug}`} className="btn btn-primary">
                Siparişe başla
              </Link>
            )}
            <Link href="/teklif" className="btn border-paper/30 text-paper border">
              Teklif iste
            </Link>
          </div>
        </div>
      </section>

      {related.length > 0 && (
        <nav aria-label="İlgili sayfalar" className="shell py-10">
          <p className="eyebrow">İlgili</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {related.map((item) => (
              <li key={item.slug}>
                <Link href={`/${item.slug}`} className="badge hover:border-ink-muted">
                  {item.heading}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </>
  );
}
