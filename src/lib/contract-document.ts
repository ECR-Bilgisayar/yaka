import { formatLira } from "@/lib/money";
import { SITE_NAME, siteUrl } from "@/lib/site";
import type { Seller } from "@/lib/terms-hash";

/**
 * Sözleşme belgesinin HTML'i — veritabanına dokunmaz (test edilebilir).
 * Veriyi contract.ts hazırlar.
 */

export type Address = {
  title?: string;
  recipient?: string;
  phone?: string;
  city?: string;
  district?: string;
  line?: string;
  postCode?: string;
  companyName?: string;
  taxOffice?: string;
  taxNumber?: string;
};

export type SelectedOption = { label?: string };

export type ContractData = {
  orderNumber: string;
  orderedAt: Date;
  acceptedAt: Date;
  version: string;
  paymentMethod: "MOKA" | "BANK_TRANSFER";
  buyer: { name: string; email: string | null; phone: string | null };
  billing: Address | null;
  shipping: Address | null;
  items: Array<{
    name: string;
    quantity: number;
    unitPrice: unknown;
    setupFee: unknown;
    lineTotal: unknown;
    options: string[];
  }>;
  totals: {
    subtotal: unknown;
    discount: unknown;
    shipping: unknown;
    taxRate: unknown;
    tax: unknown;
    grand: unknown;
  };
  /** Arşivden önce onaylanmış siparişlerde null */
  terms: { title: string; content: string; seller: Seller } | null;
};

function escape(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const dateTime = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Europe/Istanbul",
});

function addressLines(address: Address | null): string[] {
  if (!address) return [];
  return [
    address.companyName,
    address.recipient,
    address.taxOffice || address.taxNumber
      ? `Vergi dairesi / no: ${[address.taxOffice, address.taxNumber].filter(Boolean).join(" / ")}`
      : null,
    address.line,
    [address.postCode, address.district, address.city]
      .filter(Boolean)
      .join(" ") || null,
    address.phone ? `Tel: ${address.phone}` : null,
  ].filter((line): line is string => Boolean(line && line.trim()));
}

function block(title: string, lines: string[]) {
  if (lines.length === 0) return "";
  return `<div class="box"><h3>${escape(title)}</h3>${lines
    .map((line) => `<div>${escape(line)}</div>`)
    .join("")}</div>`;
}

export function contractFileName(orderNumber: string) {
  return `mesafeli-satis-sozlesmesi-${orderNumber}.html`;
}

/** Tek dosyalık, yazdırılabilir HTML belge */
export function renderContractHtml(data: ContractData): string {
  const seller = data.terms?.seller;
  const title = data.terms?.title ?? "Mesafeli Satış Sözleşmesi";

  const sellerLines = seller
    ? [
        seller.name,
        seller.taxOffice || seller.taxNumber
          ? `Vergi dairesi / no: ${[seller.taxOffice, seller.taxNumber].filter(Boolean).join(" / ")}`
          : "",
        seller.address ?? "",
        [seller.email, seller.phone].filter(Boolean).join(" · "),
        siteUrl("/"),
      ].filter(Boolean)
    : [];

  const buyerLines = [
    data.buyer.name,
    [data.buyer.email, data.buyer.phone].filter(Boolean).join(" · "),
  ].filter(Boolean);

  const itemRows = data.items
    .map(
      (item) => `<tr>
        <td>${escape(item.name)}${
          item.options.length
            ? `<div class="muted">${escape(item.options.join(" · "))}</div>`
            : ""
        }</td>
        <td class="num">${escape(item.quantity.toLocaleString("tr-TR"))}</td>
        <td class="num">${escape(formatLira(item.unitPrice))}</td>
        <td class="num">${Number(item.setupFee) > 0 ? escape(formatLira(item.setupFee)) : "—"}</td>
        <td class="num">${escape(formatLira(item.lineTotal))}</td>
      </tr>`,
    )
    .join("");

  const totalRow = (label: string, value: string, strong = false) =>
    `<tr class="${strong ? "strong" : ""}"><td colspan="4">${escape(label)}</td><td class="num">${escape(value)}</td></tr>`;

  const totals = [
    totalRow("Ara toplam (KDV hariç)", formatLira(data.totals.subtotal)),
    Number(data.totals.discount) > 0
      ? totalRow("İndirim", `−${formatLira(data.totals.discount)}`)
      : "",
    totalRow(
      "Kargo",
      Number(data.totals.shipping) > 0
        ? formatLira(data.totals.shipping)
        : "Ücretsiz",
    ),
    totalRow(
      `KDV (%${Number(data.totals.taxRate)})`,
      formatLira(data.totals.tax),
    ),
    totalRow("Toplam (KDV dahil)", formatLira(data.totals.grand), true),
  ].join("");

  const body = data.terms
    ? data.terms.content
        .split(/\n\s*\n/)
        .map((paragraph) => paragraph.trim())
        .filter(Boolean)
        .map((paragraph) => `<p>${escape(paragraph)}</p>`)
        .join("")
    : `<p class="note">Bu sipariş, sözleşme metinlerinin arşivlenmeye başlamasından önce onaylandı; onaylanan metnin kopyası saklanmadı. Onaylanan sürüm: ${escape(
        data.version,
      )}.</p>`;

  return `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)} — ${escape(data.orderNumber)}</title>
<style>
  body { font: 15px/1.6 -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: #1a2e35; background: #fff; margin: 0; }
  main { max-width: 760px; margin: 0 auto; padding: 32px 20px 48px; }
  h1 { font-size: 24px; margin: 0 0 4px; }
  h2 { font-size: 17px; margin: 32px 0 12px; padding-bottom: 6px; border-bottom: 1px solid #d8d2c7; }
  h3 { font-size: 12px; text-transform: uppercase; letter-spacing: .04em; color: #7c8d93; margin: 0 0 6px; }
  .meta { color: #40575f; font-size: 13px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; }
  .box { border: 1px solid #e7e2d9; border-radius: 6px; padding: 12px 14px; font-size: 14px; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  th, td { text-align: left; padding: 8px 6px; border-bottom: 1px solid #e7e2d9; vertical-align: top; }
  th { font-size: 12px; color: #7c8d93; font-weight: 600; }
  .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .strong td { font-weight: 700; }
  .muted { color: #7c8d93; font-size: 12px; }
  .terms p { white-space: pre-line; margin: 0 0 12px; }
  .note { background: #fbf3e3; border: 1px solid #e3c98f; border-radius: 6px; padding: 10px 12px; }
  .wrap { overflow-x: auto; }
  footer { margin-top: 32px; color: #7c8d93; font-size: 12px; }
  @media print { main { padding: 0; } a { color: inherit; } }
</style>
</head>
<body>
<main>
  <h1>${escape(title)}</h1>
  <div class="meta">
    Sipariş ${escape(data.orderNumber)} · Sipariş tarihi ${escape(dateTime.format(data.orderedAt))}<br>
    Alıcı tarafından elektronik ortamda onaylandı: <strong>${escape(dateTime.format(data.acceptedAt))}</strong>
  </div>

  <h2>Taraflar</h2>
  <div class="grid">
    ${block("Satıcı", sellerLines)}
    ${block("Alıcı", buyerLines)}
  </div>

  <h2>Sözleşme konusu ürünler ve bedel</h2>
  <div class="wrap"><table>
    <thead><tr><th>Ürün</th><th class="num">Adet</th><th class="num">Birim fiyat</th><th class="num">Kurulum</th><th class="num">Tutar</th></tr></thead>
    <tbody>${itemRows}${totals}</tbody>
  </table></div>
  <p class="meta">Fiyatlar KDV hariç birim fiyattır; toplamda KDV gösterilmiştir. Ödeme yöntemi: ${
    data.paymentMethod === "BANK_TRANSFER" ? "Havale / EFT" : "Kredi kartı"
  }.</p>

  <h2>Teslimat ve fatura</h2>
  <div class="grid">
    ${block("Teslimat adresi", addressLines(data.shipping))}
    ${block("Fatura bilgileri", addressLines(data.billing))}
  </div>

  <h2>Sözleşme metni</h2>
  <div class="terms">${body}</div>

  <footer>Bu belge ${escape(SITE_NAME)} (${escape(siteUrl("/"))}) tarafından sipariş kaydından oluşturulmuştur. Yazdırarak ya da PDF olarak kaydederek saklayabilirsiniz.</footer>
</main>
</body>
</html>`;
}
