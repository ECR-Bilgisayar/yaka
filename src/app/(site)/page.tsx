import Link from "next/link";

import { prisma } from "@/lib/prisma";
import { formatPrintSize } from "@/lib/measure";
import { formatLira } from "@/lib/money";
import { loadSettings, readNumber } from "@/lib/settings";

export default async function HomePage() {
  const [products, templates, faqs, settings] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      include: {
        priceTiers: { orderBy: { minQuantity: "asc" } },
      },
    }),
    prisma.downloadableFile.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.faq.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
    loadSettings(["min_order_quantity", "production_days"]),
  ]);

  const minQuantity = readNumber(settings, "min_order_quantity") ?? 50;
  const productionDays = readNumber(settings, "production_days");

  const lanyards = products.filter((product) => product.kind === "LANYARD");
  const cards = products.filter((product) => product.kind === "CARD");

  /** En düşük yayınlanmış birim fiyat; hiç fiyat girilmemişse null */
  function startingPrice(tiers: Array<{ unitPrice: unknown; requiresQuote: boolean }>) {
    const priced = tiers
      .filter((tier) => !tier.requiresQuote && Number(tier.unitPrice) > 0)
      .map((tier) => Number(tier.unitPrice));
    return priced.length > 0 ? Math.min(...priced) : null;
  }

  return (
    <>
      <section className="shell py-16 lg:py-24">
        <div className="max-w-2xl">
          <span className="badge spec">{minQuantity} adetten başlayan üretim</span>
          <h1 className="mt-4 text-4xl leading-[1.1] font-bold lg:text-5xl">
            Kendi tasarımınızla kurumsal yaka ipi üretimi
          </h1>
          <p className="text-ink-soft mt-4 text-lg">
            Şablonu indirin, tasarımınızı yükleyin, baskı öncesi onayı verin. Üretip kapınıza
            teslim edelim.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            {lanyards[0] && (
              <Link href={`/urun/${lanyards[0].slug}`} className="btn btn-primary">
                Tasarımını yükle
              </Link>
            )}
            <Link href="#urunler" className="btn btn-ghost">
              Ürünleri incele
            </Link>
          </div>
        </div>
      </section>

      <section id="urunler" className="shell">
        <h2 className="text-2xl font-bold">Yaka ipleri</h2>
        <div className="mt-5 grid gap-3 md:grid-cols-2">
          {lanyards.map((product) => (
            <ProductCard
              key={product.id}
              slug={product.slug}
              name={product.name}
              summary={product.summary}
              size={formatPrintSize(product.kind, product.printWidthMm, product.printHeightMm)}
              minQuantity={product.minQuantity}
              startingPrice={startingPrice(product.priceTiers)}
            />
          ))}
        </div>

        {cards.length > 0 && (
          <>
            <h2 className="mt-12 text-2xl font-bold">Kart baskısı</h2>
            <div className="mt-5 grid gap-3 md:grid-cols-2">
              {cards.map((product) => (
                <ProductCard
                  key={product.id}
                  slug={product.slug}
                  name={product.name}
                  summary={product.summary}
                  size={formatPrintSize(product.kind, product.printWidthMm, product.printHeightMm)}
                  minQuantity={product.minQuantity}
                  startingPrice={startingPrice(product.priceTiers)}
                />
              ))}
            </div>
          </>
        )}
      </section>

      <section className="shell mt-16">
        <h2 className="text-2xl font-bold">Nasıl çalışır</h2>
        <ol className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              title: "Tasarla",
              body: "Şablonu indirin, tasarımınızı hazırlayıp yükleyin.",
            },
            {
              title: "Onayla",
              body: "Baskı öncesi dijital onay görselini gönderiyoruz.",
            },
            {
              title: "Üretelim",
              body: productionDays
                ? `Onayınızdan sonra ${productionDays} iş gününde üretiyoruz.`
                : "Onayınızdan sonra üretime alıyoruz.",
            },
            { title: "Teslim al", body: "Kargoyla adresinize gönderiyoruz." },
          ].map((step, index) => (
            <li key={step.title} className="panel px-4 py-4">
              <span className="spec text-flame-500 text-sm font-bold">0{index + 1}</span>
              <h3 className="mt-1 font-semibold">{step.title}</h3>
              <p className="text-ink-soft mt-1 text-sm">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {templates.length > 0 && (
        <section className="shell mt-16">
          <h2 className="text-2xl font-bold">Şablon ve örnek dosyalar</h2>
          <p className="text-ink-soft mt-2">
            Tasarımınızı doğru ölçüde hazırlamak için şablonu indirin.
          </p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {templates.map((file) => (
              <a
                key={file.id}
                href={file.fileUrl}
                target="_blank"
                rel="noreferrer"
                className="panel hover:border-flame-500 px-4 py-4 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-medium">{file.title}</h3>
                  <span className="badge spec">{file.fileFormat}</span>
                </div>
                {file.description && (
                  <p className="text-ink-soft mt-1 text-sm">{file.description}</p>
                )}
                {file.sizeLabel && (
                  <p className="text-ink-muted spec mt-2 text-xs">{file.sizeLabel}</p>
                )}
              </a>
            ))}
          </div>
        </section>
      )}

      <section className="bg-ink text-paper mt-16 py-14">
        <div className="shell flex flex-wrap items-center justify-between gap-6">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold">Kurumsal siparişler</h2>
            <p className="text-paper/70 mt-3">
              Havale/EFT ile ödeme, e-fatura ve cari çalışma imkânı. Yüksek adetli işleriniz için
              size özel fiyat çıkarıyoruz.
            </p>
          </div>
          <Link href="/teklif" className="btn btn-primary">
            Teklif iste
          </Link>
        </div>
      </section>

      {faqs.length > 0 && (
        <section className="shell mt-16">
          <h2 className="text-2xl font-bold">Sık sorulan sorular</h2>
          <div className="mt-5 max-w-3xl space-y-2">
            {faqs.map((faq) => (
              <details key={faq.id} className="panel group px-4 py-3">
                <summary className="cursor-pointer list-none font-medium">
                  <span className="text-flame-500 mr-2 inline-block transition-transform group-open:rotate-90">
                    ›
                  </span>
                  {faq.question}
                </summary>
                <p className="text-ink-soft mt-2 pl-5 whitespace-pre-line">{faq.answer}</p>
              </details>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function ProductCard({
  slug,
  name,
  summary,
  size,
  minQuantity,
  startingPrice,
}: {
  slug: string;
  name: string;
  summary: string | null;
  size: string | null;
  minQuantity: number;
  startingPrice: number | null;
}) {
  return (
    <Link href={`/urun/${slug}`} className="panel hover:border-flame-500 block px-5 py-5 transition-colors">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-lg font-semibold">{name}</h3>
        {size && <span className="badge spec">{size}</span>}
      </div>
      {summary && <p className="text-ink-soft mt-2 text-sm">{summary}</p>}
      <div className="mt-4 flex items-baseline justify-between">
        <span className="text-ink-muted spec text-sm">min {minQuantity} adet</span>
        {startingPrice !== null ? (
          <span className="spec text-sm">
            <span className="text-ink-muted">birim </span>
            <span className="font-semibold">{formatLira(startingPrice)}</span>
            <span className="text-ink-muted">&apos;den</span>
          </span>
        ) : (
          <span className="text-flame-600 text-sm font-medium">Teklif alın</span>
        )}
      </div>
    </Link>
  );
}
