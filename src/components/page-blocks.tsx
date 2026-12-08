import Link from "next/link";

import { prisma } from "@/lib/prisma";
import { formatLira } from "@/lib/money";
import { formatPrintSize } from "@/lib/measure";
import { loadSettings, readNumber, readText, type SettingsMap } from "@/lib/settings";
import { OPERATOR_NAME } from "@/lib/site";
import type { PageBlockName } from "@/lib/page-blocks";

/**
 * Bilgi sayfalarındaki [[blok]] bölümleri (bkz. lib/page-blocks.ts).
 * Veri yalnızca sayfada geçen bloklar için yüklenir.
 */

export async function loadPageBlockData(names: PageBlockName[], settings: SettingsMap) {
  const has = (name: PageBlockName) => names.includes(name);
  const [products, widths, files, rates, faqs] = await Promise.all([
    has("olculer") || has("urunler")
      ? prisma.product.findMany({
          where: { isActive: true },
          orderBy: { sortOrder: "asc" },
          select: {
            slug: true,
            name: true,
            kind: true,
            summary: true,
            printWidthMm: true,
            printHeightMm: true,
            minQuantity: true,
          },
        })
      : [],
    has("olculer")
      ? prisma.optionValue.findMany({
          where: { isActive: true, option: { code: "width" } },
          orderBy: { sortOrder: "asc" },
          select: { label: true },
        })
      : [],
    has("sablonlar")
      ? prisma.downloadableFile.findMany({
          where: { isActive: true },
          orderBy: { sortOrder: "asc" },
          select: {
            id: true,
            title: true,
            description: true,
            fileUrl: true,
            fileFormat: true,
            sizeLabel: true,
          },
        })
      : [],
    has("kargo")
      ? prisma.shippingRate.findMany({
          where: { isActive: true },
          orderBy: [{ sortOrder: "asc" }, { minSubtotal: "asc" }],
          select: {
            id: true,
            label: true,
            minSubtotal: true,
            maxSubtotal: true,
            fee: true,
            cities: true,
          },
        })
      : [],
    has("sss")
      ? prisma.faq.findMany({
          where: { isActive: true },
          orderBy: { sortOrder: "asc" },
          select: { id: true, question: true, answer: true, category: true },
        })
      : [],
  ]);
  return { products, widths, files, rates, faqs, settings };
}

export type PageBlockData = Awaited<ReturnType<typeof loadPageBlockData>>;

export function PageBlock({ name, data }: { name: PageBlockName; data: PageBlockData }) {
  switch (name) {
    case "olculer":
      return <SizesBlock data={data} />;
    case "sablonlar":
      return <TemplatesBlock data={data} />;
    case "urunler":
      return <ProductsBlock data={data} />;
    case "kargo":
      return <ShippingBlock data={data} />;
    case "sss":
      return <FaqBlock data={data} />;
    case "iletisim":
      return <ContactBlock data={data} />;
  }
}

function SizesBlock({ data }: { data: PageBlockData }) {
  if (data.products.length === 0) return null;
  return (
    <div className="panel overflow-x-auto">
      <table className="w-full min-w-[480px] text-sm">
        <thead className="text-ink-muted border-line border-b text-left text-xs">
          <tr>
            <th className="px-4 py-2.5 font-medium">Ürün</th>
            <th className="px-4 py-2.5 font-medium">Baskı ölçüsü</th>
            <th className="px-4 py-2.5 text-right font-medium">En az</th>
          </tr>
        </thead>
        <tbody>
          {data.products.map((product) => (
            <tr key={product.slug} className="border-line-soft border-b last:border-0">
              <td className="px-4 py-2.5">
                <Link href={`/urun/${product.slug}`} className="hover:underline">
                  {product.name}
                </Link>
              </td>
              <td className="spec px-4 py-2.5">
                {formatPrintSize(product.kind, product.printWidthMm, product.printHeightMm) ?? "—"}
                {product.kind === "LANYARD" && data.widths.length > 0 && (
                  <span className="text-ink-muted">
                    {" "}
                    · genişlik {data.widths.map((width) => width.label).join(", ")}
                  </span>
                )}
              </td>
              <td className="spec px-4 py-2.5 text-right">{product.minQuantity} adet</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TemplatesBlock({ data }: { data: PageBlockData }) {
  if (data.files.length === 0) {
    return (
      <p className="text-ink-muted text-sm">
        Şablonlar ürün sayfalarındaki “Tasarımınız” bölümünden de indirilebilir.
      </p>
    );
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {data.files.map((file) => (
        <li key={file.id} className="panel flex items-start justify-between gap-3 px-4 py-3">
          <div>
            <p className="font-medium">{file.title}</p>
            <p className="text-ink-muted spec text-xs">
              {[file.fileFormat, file.sizeLabel].filter(Boolean).join(" · ")}
            </p>
            {file.description && <p className="text-ink-soft mt-1 text-sm">{file.description}</p>}
          </div>
          <a href={file.fileUrl} download className="btn btn-ghost shrink-0 px-3 py-1.5 text-sm">
            İndir
          </a>
        </li>
      ))}
    </ul>
  );
}

function ProductsBlock({ data }: { data: PageBlockData }) {
  if (data.products.length === 0) return null;
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {data.products.map((product) => (
        <li key={product.slug}>
          <Link
            href={`/urun/${product.slug}`}
            className="panel hover:border-flame-500 block px-4 py-3 transition-colors"
          >
            <span className="font-medium">{product.name}</span>
            {product.summary && (
              <span className="text-ink-muted mt-0.5 block text-sm">{product.summary}</span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function rangeLabel(min: unknown, max: unknown) {
  const from = Number(min);
  if (max === null || max === undefined)
    return from > 0 ? `${formatLira(from)} ve üzeri` : "Tüm siparişler";
  return `${formatLira(from)} – ${formatLira(max)}`;
}

function ShippingBlock({ data }: { data: PageBlockData }) {
  const productionDays = readNumber(data.settings, "production_days");
  const expressDays = readNumber(data.settings, "express_production_days");
  const carrier = readText(data.settings, "shipping_carrier");
  const note = readText(data.settings, "shipping_note");
  const facts = [
    productionDays && ["Üretim süresi", `${productionDays} iş günü (baskı onayından sonra)`],
    expressDays && ["Ekspres üretim", `${expressDays} iş günü (ücretli, ürün sayfasında seçilir)`],
    carrier && ["Kargo firması", carrier],
  ].filter(Boolean) as Array<[string, string]>;

  return (
    <div className="space-y-4">
      {facts.length > 0 && (
        <dl className="panel divide-line-soft divide-y text-sm">
          {facts.map(([label, value]) => (
            <div key={label} className="flex flex-wrap justify-between gap-2 px-4 py-2.5">
              <dt className="text-ink-muted">{label}</dt>
              <dd className="text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {data.rates.length > 0 ? (
        <div className="panel overflow-x-auto">
          <table className="w-full min-w-[420px] text-sm">
            <thead className="text-ink-muted border-line border-b text-left text-xs">
              <tr>
                <th className="px-4 py-2.5 font-medium">Sipariş tutarı (KDV hariç)</th>
                <th className="px-4 py-2.5 font-medium">Bölge</th>
                <th className="px-4 py-2.5 text-right font-medium">Kargo</th>
              </tr>
            </thead>
            <tbody>
              {data.rates.map((rate) => (
                <tr key={rate.id} className="border-line-soft border-b last:border-0">
                  <td className="spec px-4 py-2.5">
                    {rangeLabel(rate.minSubtotal, rate.maxSubtotal)}
                  </td>
                  <td className="px-4 py-2.5">
                    {rate.cities.length ? rate.cities.join(", ") : "Türkiye geneli"}
                  </td>
                  <td className="spec px-4 py-2.5 text-right">
                    {Number(rate.fee) > 0 ? formatLira(rate.fee) : "Ücretsiz"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-ink-soft text-sm">Kargo ücreti sepette, adrese göre hesaplanır.</p>
      )}
      {note && <p className="text-ink-soft text-sm whitespace-pre-line">{note}</p>}
    </div>
  );
}

function FaqBlock({ data }: { data: PageBlockData }) {
  if (data.faqs.length === 0) return null;
  const groups = new Map<string, PageBlockData["faqs"]>();
  for (const faq of data.faqs) {
    const key = faq.category?.trim() || "Genel";
    groups.set(key, [...(groups.get(key) ?? []), faq]);
  }
  return (
    <div className="space-y-8">
      {[...groups.entries()].map(([category, items]) => (
        <section key={category}>
          {groups.size > 1 && <h3 className="mb-3 text-lg">{category}</h3>}
          <div className="divide-line-soft border-line divide-y rounded-[6px] border">
            {items.map((faq) => (
              <details key={faq.id} className="group px-4 py-3">
                <summary className="cursor-pointer list-none font-medium">
                  <span className="flex items-start justify-between gap-3">
                    {faq.question}
                    <span
                      className="text-ink-muted transition-transform group-open:rotate-45"
                      aria-hidden
                    >
                      +
                    </span>
                  </span>
                </summary>
                <p className="text-ink-soft mt-2 text-sm leading-relaxed whitespace-pre-line">
                  {faq.answer}
                </p>
              </details>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function ContactBlock({ data }: { data: PageBlockData }) {
  const read = (key: string) => readText(data.settings, key);
  const company = read("company_legal_name") ?? OPERATOR_NAME;
  const phone = read("contact_phone");
  const email = read("contact_email");
  const whatsapp = read("whatsapp_number");
  const address = read("company_address");
  return (
    <div className="panel grid gap-4 px-5 py-5 text-sm sm:grid-cols-2">
      <div>
        <p className="text-ink-muted text-xs">Şirket</p>
        <p className="text-ink mt-0.5 font-medium">{company}</p>
        {address && <p className="text-ink-soft mt-1 whitespace-pre-line">{address}</p>}
      </div>
      <div className="space-y-1.5">
        {phone && (
          <p>
            <span className="text-ink-muted">Telefon: </span>
            <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="text-ink hover:underline">
              {phone}
            </a>
          </p>
        )}
        {whatsapp && (
          <p>
            <span className="text-ink-muted">WhatsApp: </span>
            <a
              href={`https://wa.me/${whatsapp.replace(/\D/g, "")}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-ink hover:underline"
            >
              {whatsapp}
            </a>
          </p>
        )}
        {email && (
          <p>
            <span className="text-ink-muted">E-posta: </span>
            <a href={`mailto:${email}`} className="text-ink hover:underline">
              {email}
            </a>
          </p>
        )}
        <p className="pt-2">
          <Link href="/teklif" className="text-flame-600 font-medium hover:underline">
            Yüksek adet ya da özel iş için teklif isteyin →
          </Link>
        </p>
      </div>
    </div>
  );
}

/** Sayfa için ayarlar: blokların ve {{değişken}}lerin ihtiyacı */
export function loadPageSettings() {
  return loadSettings([
    "production_days",
    "express_production_days",
    "proof_expiry_days",
    "min_order_quantity",
    "tax_rate",
    "shipping_carrier",
    "shipping_note",
    "company_legal_name",
    "company_address",
    "contact_phone",
    "contact_email",
    "whatsapp_number",
  ]);
}
