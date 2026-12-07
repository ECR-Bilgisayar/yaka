import Link from "next/link";

import { prisma } from "@/lib/prisma";
import { formatPrintSize } from "@/lib/measure";
import { formatLira } from "@/lib/money";
import { loadSettings, readBoolean, readNumber, taxRate } from "@/lib/settings";
import { Lanyard3D } from "@/components/lanyard-3d";
import { jsonLd } from "@/lib/site";
import { PriceTable } from "@/components/price-table";
import { ProductSketch } from "@/components/illustrations";

export default async function HomePage() {
  const [products, templates, faqs, settings] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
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
    prisma.downloadableFile.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.faq.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
    loadSettings([
      "min_order_quantity",
      "production_days",
      "tax_rate",
      "prices_include_tax",
      "quote_threshold_quantity",
      "moka_enabled",
      "bank_transfer_enabled",
    ]),
  ]);

  // Fiyat rehberi açılış sayfası yayındaysa fiyat bölümünden bağlantı verilir
  const priceGuide = await prisma.landingPage.findFirst({
    where: { slug: "yaka-ipi-fiyatlari", isActive: true },
    select: { slug: true },
  });

  const minQuantity = readNumber(settings, "min_order_quantity") ?? 50;
  const productionDays = readNumber(settings, "production_days");

  const lanyards = products.filter((product) => product.kind === "LANYARD");
  const cards = products.filter((product) => product.kind === "CARD");

  /**
   * Aynı sıradaki kartlardan birinde fotoğraf varsa, fotoğrafı olmayan karta
   * teknik çizim konur — kartlar aynı boyda, aynı düzende kalsın. Hiçbirinde
   * fotoğraf yoksa çizim de yok; kartlar sade ve kısa kalır.
   */
  function sketchFor(product: (typeof products)[number], group: typeof products) {
    if (product.images.length > 0 || !group.some((item) => item.images.length > 0)) return null;
    return {
      kind: product.kind,
      hookType: product.hookType,
      widthMm: product.printWidthMm === null ? null : Number(product.printWidthMm),
      heightMm: product.printHeightMm === null ? null : Number(product.printHeightMm),
      sizeLabel: formatPrintSize(product.kind, product.printWidthMm, product.printHeightMm),
    };
  }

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

  // Ödeme yöntemi metni panel ayarından gelir; sayfanın iki yerinde farklı
  // yöntem yazması (şeritte "havale", kurumsalda "kredi kartı") önlenir.
  const cardPayment = readBoolean(settings, "moka_enabled");
  const bankTransfer = readBoolean(settings, "bank_transfer_enabled", true);
  const paymentLabel =
    cardPayment && bankTransfer
      ? "Kredi kartı veya havale/EFT"
      : cardPayment
        ? "Kredi kartı"
        : "Havale/EFT";

  const heroStats = [
    { value: minQuantity.toString(), label: "adetten başlar" },
    ...(lanyards.length ? [{ value: "90/92", label: "cm boy seçeneği" }] : []),
    // Üretim süresi panelde girilmemişse "—" göstermek yerine hiç gösterme
    ...(productionDays ? [{ value: String(productionDays), label: "iş günü üretim" }] : []),
  ];

  return (
    <>
      {/* ------------------------------------------------------------- hero */}
      <section className="relative overflow-hidden">
        <div className="shell grid items-center gap-10 py-14 lg:grid-cols-[1.05fr_0.95fr] lg:py-20">
          <div className="rise">
            {/* Sayfanın başlığı arama motoru için anahtar kelimeyi taşıyor;
                büyük slogan görsel başlık olarak kalıyor */}
            <h1 className="eyebrow">Logolu yaka ipi ve kart baskısı</h1>

            <p className="display-xl mt-6">
              Kendi tasarımınız,
              <br />
              <span className="accent-word">kusursuz</span> baskı.
            </p>

            <p className="lede mt-7 max-w-lg">
              Şablonu indirin, tasarımınızı yükleyin, baskı öncesi onayı verin. {minQuantity}{" "}
              adetten başlıyoruz — üretip kapınıza teslim ediyoruz.
            </p>

            <div className="mt-9 flex flex-wrap gap-3">
              {lanyards[0] && (
                <Link href={`/urun/${lanyards[0].slug}`} className="btn btn-primary">
                  Tasarımını yükle
                </Link>
              )}
              <Link href="/teklif" className="btn btn-ghost">
                Teklif iste
              </Link>
            </div>

            <dl
              className={`border-line mt-12 grid max-w-lg border-t pt-6 ${
                heroStats.length === 3 ? "grid-cols-3" : heroStats.length === 2 ? "grid-cols-2" : "grid-cols-1"
              }`}
            >
              {heroStats.map((stat) => (
                <div key={stat.label}>
                  <dt className="spec text-ink text-3xl font-medium">{stat.value}</dt>
                  <dd className="text-ink-muted mt-1 text-xs">{stat.label}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="relative order-first h-[380px] lg:order-last lg:h-[600px]">
            {/* Zeminde yumuşak bir ışık havuzu; 3B nesneyi sayfaya oturtuyor */}
            <div
              className="pointer-events-none absolute inset-0 opacity-70"
              style={{
                background:
                  "radial-gradient(58% 46% at 50% 42%, rgba(232,84,47,0.13) 0%, rgba(247,245,241,0) 72%)",
              }}
              aria-hidden
            />
            <Lanyard3D className="absolute inset-0" />
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------- şerit */}
      <section className="bg-ink text-paper relative overflow-hidden py-4">
        <div className="marquee">
          {[0, 1].map((copy) => (
            <div key={copy} className="flex shrink-0 gap-12" aria-hidden={copy === 1}>
              {[
                "Tek kanca 90 cm",
                "Çift kanca 92 cm",
                "10 – 25 mm genişlik",
                "Sublimasyon baskı",
                "PVC 90 × 130 mm",
                "Ofset 100 × 140 mm",
                "Baskı öncesi dijital onay",
                cardPayment ? "E-fatura · kart & havale" : "E-fatura & havale",
              ].map((item) => (
                <span
                  key={item}
                  className="spec text-paper/60 flex shrink-0 items-center gap-12 text-sm whitespace-nowrap"
                >
                  {item}
                  <span className="bg-flame-500 inline-block size-1 rounded-full" />
                </span>
              ))}
            </div>
          ))}
        </div>
      </section>

      {/* --------------------------------------------------------- ürünler */}
      <section id="urunler" className="shell py-20 lg:py-28">
        <div className="rule">
          <p className="eyebrow">01 — Ürünler</p>
        </div>

        <h2 className="display-lg mt-6 max-w-2xl">
          {countWord(products.length)} ürün, sonsuz <span className="accent-word">tasarım</span>.
        </h2>

        <div className="mt-10 grid gap-4 md:grid-cols-2">
          {lanyards.map((product, index) => (
            <ProductCard
              key={product.id}
              index={index + 1}
              slug={product.slug}
              name={product.name}
              summary={product.summary}
              size={formatPrintSize(product.kind, product.printWidthMm, product.printHeightMm)}
              minQuantity={product.minQuantity}
              price={cardPrice(product.minQuantity, product.priceTiers)}
              cover={product.images[0] ?? null}
              sketch={sketchFor(product, lanyards)}
            />
          ))}
        </div>

        {cards.length > 0 && (
          <>
            <div className="rule mt-20">
              <p className="eyebrow">02 — Kart baskısı</p>
            </div>
            <h2 className="display-lg mt-6 max-w-2xl">
              Yaka ipini <span className="accent-word">tamamlayan</span> kart.
            </h2>
            <div className="mt-10 grid gap-4 md:grid-cols-2">
              {cards.map((product, index) => (
                <ProductCard
                  key={product.id}
                  index={lanyards.length + index + 1}
                  slug={product.slug}
                  name={product.name}
                  summary={product.summary}
                  size={formatPrintSize(product.kind, product.printWidthMm, product.printHeightMm)}
                  minQuantity={product.minQuantity}
                  price={cardPrice(product.minQuantity, product.priceTiers)}
                  cover={product.images[0] ?? null}
                  sketch={sketchFor(product, cards)}
                />
              ))}
            </div>
          </>
        )}
      </section>

      {/* --------------------------------------------------- nasıl çalışır */}
      <section className="border-line border-y">
        <div className="shell py-20 lg:py-28">
          <div className="rule">
            <p className="eyebrow">Süreç</p>
          </div>

          <h2 className="display-lg mt-6 max-w-2xl">
            Dört adım, <span className="accent-word">sürprizsiz</span> teslim.
          </h2>

          <ol className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                title: "Tasarla",
                body: "Şablonu indirin, tasarımınızı hazırlayıp yükleyin. Ölçü ve çözünürlüğü anında kontrol ediyoruz.",
              },
              {
                title: "Onayla",
                body: "Baskı öncesi dijital onay görselini gönderiyoruz. Onayınız olmadan makineye girmiyor.",
              },
              {
                title: "Üretelim",
                body: productionDays
                  ? `Onayınızdan sonra ${productionDays} iş gününde üretiyoruz.`
                  : "Onayınızdan sonra üretime alıyoruz.",
              },
              {
                title: "Teslim al",
                body: "Kargoyla adresinize gönderiyoruz, takip numarasını panelinizden görüyorsunuz.",
              },
            ].map((step, index) => (
              <li key={step.title} className="border-line border-t pt-5">
                <span className="spec text-flame-500 text-sm">0{index + 1}</span>
                <h3 className="mt-3 text-2xl">{step.title}</h3>
                <p className="text-ink-soft mt-2 text-sm leading-relaxed">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* --------------------------------------------------------- fiyatlar */}
      {hasPrices && (
        <section id="fiyatlar" className="shell py-20 lg:py-28">
          <div className="rule">
            <p className="eyebrow">Fiyatlar</p>
          </div>
          <div className="mt-6 flex flex-wrap items-end justify-between gap-4">
            <h2 className="display-lg max-w-2xl">
              Adet arttıkça <span className="accent-word">birim fiyat</span> düşer.
            </h2>
            {priceGuide && (
              <Link
                href={`/${priceGuide.slug}`}
                className="text-flame-600 text-sm font-medium hover:underline"
              >
                Fiyatı neler etkiler? →
              </Link>
            )}
          </div>
          <div className="mt-10">
            <PriceTable
              products={priceProducts}
              taxRate={taxRate(settings)}
              pricesIncludeTax={readBoolean(settings, "prices_include_tax", false)}
              quoteAboveQuantity={readNumber(settings, "quote_threshold_quantity")}
            />
          </div>
        </section>
      )}

      {/* -------------------------------------------------------- şablonlar */}
      {templates.length > 0 && (
        <section className="shell py-20 lg:py-28">
          <div className="rule">
            <p className="eyebrow">Şablonlar</p>
          </div>
          <h2 className="display-lg mt-6 max-w-2xl">Doğru ölçüyle başlayın.</h2>
          <p className="lede mt-4 max-w-lg">
            Tasarımınızı bu şablonların üzerine kurarsanız baskı alanı birebir oturur.
          </p>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {templates.map((file) => (
              <a
                key={file.id}
                href={file.fileUrl}
                target="_blank"
                rel="noreferrer"
                className="panel lift group px-5 py-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-xl">{file.title}</h3>
                  <span className="badge">{file.fileFormat}</span>
                </div>
                {file.description && (
                  <p className="text-ink-soft mt-2 text-sm">{file.description}</p>
                )}
                <div className="border-line-soft mt-5 flex items-center justify-between border-t pt-3">
                  <span className="spec text-ink-muted text-xs">{file.sizeLabel ?? "—"}</span>
                  <span className="text-flame-600 text-sm font-medium">İndir →</span>
                </div>
              </a>
            ))}
          </div>
        </section>
      )}

      {/* --------------------------------------------------------- kurumsal */}
      <section className="bg-ink text-paper grain relative overflow-hidden">
        <div className="shell relative py-20 lg:py-28">
          <div className="grid items-end gap-10 lg:grid-cols-[1.1fr_0.9fr]">
            <div>
              <p className="eyebrow text-paper/40">Kurumsal</p>
              <h2 className="display-lg mt-6 max-w-xl">
                Kurumsal alımda beklediğiniz <span className="accent-word">düzen</span>.
              </h2>
              <p className="mt-6 max-w-lg text-lg leading-relaxed text-paper/70">
                {cardPayment ? "Kredi kartı veya havale/EFT" : "Havale/EFT"} ile ödeme, e-fatura, cari çalışma ve yüksek adetlerde size özel fiyat.
                Tekrar siparişte aynı tasarımı tek tıkla yeniden gönderiyorsunuz.
              </p>
              <Link href="/teklif" className="btn btn-primary mt-8">
                Teklif iste
              </Link>
            </div>

            <ul className="border-paper/15 divide-paper/10 divide-y border-t">
              {[
                ["Ödeme", paymentLabel],
                ["Fatura", "E-fatura ve e-arşiv"],
                ["Cari", "Anlaşmalı müşteriye özel fiyat"],
                ["Takip", "Sipariş durumu kendi panelinizde"],
              ].map(([label, value]) => (
                <li key={label} className="flex items-baseline justify-between gap-4 py-3.5">
                  <span className="spec text-paper/40 text-xs tracking-wider uppercase">
                    {label}
                  </span>
                  <span className="text-right text-sm text-paper/90">{value}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* -------------------------------------------------------------- sss */}
      {faqs.length > 0 && (
        <section className="shell py-20 lg:py-28">
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: jsonLd({
                "@context": "https://schema.org",
                "@type": "FAQPage",
                mainEntity: faqs.map((faq) => ({
                  "@type": "Question",
                  name: faq.question,
                  acceptedAnswer: { "@type": "Answer", text: faq.answer },
                })),
              }),
            }}
          />
          <div className="rule">
            <p className="eyebrow">Sık sorulanlar</p>
          </div>
          <h2 className="display-lg mt-6 max-w-2xl">Aklınıza takılanlar.</h2>

          <div className="border-line mt-10 max-w-3xl border-t">
            {faqs.map((faq) => (
              <details key={faq.id} className="border-line group border-b">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5">
                  <span className="text-lg font-medium">{faq.question}</span>
                  <span className="text-flame-500 shrink-0 text-xl transition-transform group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="text-ink-soft pb-5 leading-relaxed whitespace-pre-line">
                  {faq.answer}
                </p>
              </details>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function ProductCard({
  index,
  slug,
  name,
  summary,
  size,
  minQuantity,
  price,
  cover,
  sketch,
}: {
  cover?: { url: string; alt: string | null } | null;
  sketch?: React.ComponentProps<typeof ProductSketch> | null;
  index: number;
  slug: string;
  name: string;
  summary: string | null;
  size: string | null;
  minQuantity: number;
  price: CardPrice | null;
}) {
  return (
    // Kart ızgara satırının boyuna uzar; alt satır (adet / fiyat) hep en altta
    <Link href={`/urun/${slug}`} className="panel lift group flex h-full flex-col overflow-hidden">
      {cover && (
        <div className="border-line bg-paper-sunken border-b">
          {/* eslint-disable-next-line @next/next/no-img-element -- depolama adresi */}
          <img
            src={cover.url}
            alt={cover.alt ?? name}
            loading="lazy"
            className="aspect-[16/9] w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
          />
        </div>
      )}
      {!cover && sketch && (
        <ProductSketch {...sketch} className="border-line aspect-[16/9] border-b" />
      )}
      <div className="flex flex-1 flex-col px-6 py-6">
        <div className="flex items-start justify-between gap-4">
          <span className="spec text-ink-muted text-xs">{String(index).padStart(2, "0")}</span>
          {size && <span className="badge">{size}</span>}
        </div>

        <h3 className="mt-6 text-3xl">{name}</h3>
        {summary && (
          <p className="text-ink-soft mt-3 max-w-sm text-sm leading-relaxed">{summary}</p>
        )}

        {/* Boşluk esner: alt satır kart ne kadar uzarsa uzasın en altta */}
        <div className="min-h-8 flex-1" />
        <div className="border-line-soft flex items-end justify-between border-t pt-4">
          <span className="spec text-ink-muted text-xs">min {minQuantity} adet</span>
          {price !== null ? (
            <span className="text-right">
              <span className="spec text-ink text-xl font-medium">{formatLira(price.base)}</span>{" "}
              <span className="text-ink-muted text-xs">/ adet</span>
              {price.best && (
                <span className="text-ink-muted spec mt-0.5 block text-xs">
                  {price.best.minQuantity.toLocaleString("tr-TR")}+ adette{" "}
                  {formatLira(price.best.unitPrice)}
                </span>
              )}
            </span>
          ) : (
            <span className="text-flame-600 text-sm font-medium">
              Teklif alın{" "}
              <span className="inline-block transition-transform group-hover:translate-x-1">→</span>
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

type Tier = { minQuantity: number; unitPrice: unknown; requiresQuote: boolean };

type CardPrice = {
  /** Minimum adette ödenecek birim fiyat — ürün sayfasının varsayılanı */
  base: number;
  /** Daha yüksek adette daha düşük fiyat varsa en düşüğü */
  best: { minQuantity: number; unitPrice: number } | null;
};

/**
 * Kartta gösterilecek fiyat. Eskiden en düşük kademe fiyatı (ör. 1.001+ adet)
 * "₺15'ten" diye gösteriliyordu; ürün sayfası ise minimum adette ₺20
 * açılıyordu. Artık önce minimum adetteki fiyat, altında en iyi kademe.
 * Minimum adetteki kademe fiyatsız ya da teklife ayrılmışsa "Teklif alın".
 */
function cardPrice(minQuantity: number, tiers: Tier[]): CardPrice | null {
  const priced = tiers
    .filter((tier) => !tier.requiresQuote && Number(tier.unitPrice) > 0)
    .map((tier) => ({ minQuantity: tier.minQuantity, unitPrice: Number(tier.unitPrice) }))
    .sort((a, b) => a.minQuantity - b.minQuantity);

  const baseTier = [...tiers]
    .filter((tier) => tier.minQuantity <= minQuantity)
    .sort((a, b) => b.minQuantity - a.minQuantity)[0];
  if (!baseTier || baseTier.requiresQuote || !(Number(baseTier.unitPrice) > 0)) return null;

  const base = Number(baseTier.unitPrice);
  const cheapest = priced.reduce<CardPrice["best"]>(
    (best, tier) => (tier.unitPrice < (best?.unitPrice ?? base) ? tier : best),
    null,
  );

  return { base, best: cheapest };
}

const COUNT_WORDS = ["", "Tek", "İki", "Üç", "Dört", "Beş", "Altı", "Yedi", "Sekiz", "Dokuz", "On"];

/** Başlıktaki ürün sayısı veritabanındaki aktif ürün sayısından gelir */
function countWord(count: number) {
  return COUNT_WORDS[count] ?? count.toLocaleString("tr-TR");
}
