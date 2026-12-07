/**
 * Raporlama — dönem hesabı ve özet hesaplamalar.
 *
 * Bu dosya veritabanına dokunmaz (bkz. report-data.ts): sorgudan gelen
 * satırları alıp özetler. Böylece kurallar birim testiyle sınanabiliyor.
 *
 * Satış tanımı: ödemesi alınmış (paidAt dolu) ve iptal edilmemiş sipariş.
 * Satış hangi döneme yazılır: ödemenin alındığı gün. Havale bekleyen ya da
 * kartla ödenmemiş sipariş satış sayılmaz, "ödeme bekleyen" olarak ayrıca
 * gösterilir.
 *
 * Günler Türkiye saatine göre bölünür (UTC+3, yaz saati uygulaması yok);
 * sunucu UTC'de çalışsa da gece 00:30'da verilen sipariş doğru güne düşer.
 */

import { toKurus, type Kurus } from "@/lib/money";

const TR_OFFSET_MS = 3 * 3_600_000;
const DAY_MS = 86_400_000;

// ------------------------------------------------------------------ dönem

export const PERIOD_PRESETS = {
  "bu-ay": "Bu ay",
  "gecen-ay": "Geçen ay",
  "son-30": "Son 30 gün",
  "son-90": "Son 90 gün",
  "bu-yil": "Bu yıl",
  "gecen-yil": "Geçen yıl",
} as const;

export type PeriodPreset = keyof typeof PERIOD_PRESETS;

export type Granularity = "day" | "month";

export type Period = {
  /** Dahil — Türkiye saatiyle günün başı */
  start: Date;
  /** Hariç — Türkiye saatiyle bitiş gününden sonraki günün başı */
  end: Date;
  /** Karşılaştırma için hemen önceki eş uzunluktaki dönem */
  previous: { start: Date; end: Date };
  label: string;
  preset: PeriodPreset | "ozel";
  granularity: Granularity;
  /** Formdaki tarih alanları için YYYY-AA-GG (bitiş dahil) */
  from: string;
  to: string;
};

type Ymd = { y: number; m: number; d: number };

/** Anın Türkiye saatindeki takvim günü (m: 1–12) */
export function trDate(at: Date): Ymd {
  const shifted = new Date(at.getTime() + TR_OFFSET_MS);
  return {
    y: shifted.getUTCFullYear(),
    m: shifted.getUTCMonth() + 1,
    d: shifted.getUTCDate(),
  };
}

/** Türkiye saatiyle o günün 00:00'ı. Taşan ay/gün değerleri normalize edilir. */
export function trStartOf(y: number, m: number, d = 1): Date {
  return new Date(Date.UTC(y, m - 1, d) - TR_OFFSET_MS);
}

function ymdString({ y, m, d }: Ymd) {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Bugünün Türkiye saatiyle tarihi, YYYY-AA-GG (form varsayılanları için) */
export function trToday(now = new Date()) {
  return ymdString(trDate(now));
}

function parseYmd(value: string | undefined): Ymd | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? "");
  if (!match) return null;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return null;
  return { y, m, d };
}

const MONTHS = [
  "Ocak",
  "Şubat",
  "Mart",
  "Nisan",
  "Mayıs",
  "Haziran",
  "Temmuz",
  "Ağustos",
  "Eylül",
  "Ekim",
  "Kasım",
  "Aralık",
];

function formatYmd({ y, m, d }: Ymd) {
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** En uzun özel aralık — 3 yıl. Daha uzunu sorguyu gereksiz büyütür. */
const MAX_RANGE_DAYS = 3 * 366;

/**
 * Adres çubuğundaki ?donem=…&bas=…&bit=… değerlerinden dönem. Geçersiz ya da
 * eksik değerde "bu ay"a düşer — rapor sayfası hiçbir girdide hata vermez.
 */
export function resolvePeriod(
  params: { donem?: string; bas?: string; bit?: string },
  now = new Date(),
): Period {
  const today = trDate(now);
  const tomorrow = trStartOf(today.y, today.m, today.d + 1);

  let start: Date;
  let end: Date;
  let preset: Period["preset"] = "bu-ay";
  let label: string;
  let previous: Period["previous"] | null = null;

  const from = parseYmd(params.bas);
  const to = parseYmd(params.bit);

  if (params.donem === "ozel" && from && to) {
    let [a, b] = [from, to];
    if (trStartOf(a.y, a.m, a.d) > trStartOf(b.y, b.m, b.d)) [a, b] = [b, a];
    start = trStartOf(a.y, a.m, a.d);
    end = trStartOf(b.y, b.m, b.d + 1);
    if ((end.getTime() - start.getTime()) / DAY_MS > MAX_RANGE_DAYS) {
      start = new Date(end.getTime() - MAX_RANGE_DAYS * DAY_MS);
    }
    preset = "ozel";
    label = `${formatYmd(trDate(start))} – ${formatYmd(b)}`;
  } else {
    preset =
      params.donem && params.donem in PERIOD_PRESETS ? (params.donem as PeriodPreset) : "bu-ay";
    label = PERIOD_PRESETS[preset];
    switch (preset) {
      case "gecen-ay":
        start = trStartOf(today.y, today.m - 1);
        end = trStartOf(today.y, today.m);
        previous = { start: trStartOf(today.y, today.m - 2), end: start };
        break;
      case "son-30":
      case "son-90": {
        const days = preset === "son-30" ? 30 : 90;
        end = tomorrow;
        start = trStartOf(today.y, today.m, today.d + 1 - days);
        break;
      }
      case "bu-yil":
        start = trStartOf(today.y, 1);
        end = tomorrow;
        // Geçen yılın aynı günlerine kadar — yarım yılı tam yılla kıyaslamasın
        previous = {
          start: trStartOf(today.y - 1, 1),
          end: trStartOf(today.y - 1, today.m, today.d + 1),
        };
        break;
      case "gecen-yil":
        start = trStartOf(today.y - 1, 1);
        end = trStartOf(today.y, 1);
        previous = { start: trStartOf(today.y - 2, 1), end: start };
        break;
      default:
        start = trStartOf(today.y, today.m);
        end = tomorrow;
        // Geçen ayın aynı günlerine kadar (ör. 1–7 Aralık ↔ 1–7 Kasım)
        previous = {
          start: trStartOf(today.y, today.m - 1),
          end: trStartOf(
            today.y,
            today.m - 1,
            Math.min(today.d, daysInMonth(today.y, today.m - 1)) + 1,
          ),
        };
    }
  }

  if (!previous) {
    const length = end.getTime() - start.getTime();
    previous = { start: new Date(start.getTime() - length), end: start };
  }

  const days = Math.round((end.getTime() - start.getTime()) / DAY_MS);
  return {
    start,
    end,
    previous,
    label,
    preset,
    granularity: days > 62 ? "month" : "day",
    from: ymdString(trDate(start)),
    to: ymdString(trDate(new Date(end.getTime() - 1))),
  };
}

function daysInMonth(y: number, m: number) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

// ------------------------------------------------------------- zaman serisi

export type Bucket = {
  key: string;
  label: string;
  start: Date;
  total: Kurus;
  orders: number;
};

function bucketKey(at: Date, granularity: Granularity) {
  const { y, m, d } = trDate(at);
  return granularity === "month" ? `${y}-${String(m).padStart(2, "0")}` : ymdString({ y, m, d });
}

/** Dönemi gün ya da ay dilimlerine böler; satışı olmayan dilimler 0 ile yer alır */
export function emptyBuckets(period: Pick<Period, "start" | "end" | "granularity">): Bucket[] {
  const buckets: Bucket[] = [];
  const first = trDate(period.start);
  for (let i = 0; i < 2000; i++) {
    const start =
      period.granularity === "month"
        ? trStartOf(first.y, first.m + i)
        : trStartOf(first.y, first.m, first.d + i);
    if (start >= period.end) break;
    const { y, m, d } = trDate(start);
    buckets.push({
      key: bucketKey(start, period.granularity),
      label: period.granularity === "month" ? `${MONTHS[m - 1]} ${y}` : `${d} ${MONTHS[m - 1]}`,
      start,
      total: 0,
      orders: 0,
    });
  }
  return buckets;
}

// -------------------------------------------------------------------- satış

type Money = unknown; // Prisma Decimal | number | string

export type SaleRow = {
  id: string;
  orderNumber: string;
  paidAt: Date;
  grandTotal: Money;
  taxAmount: Money;
  paymentMethod: "MOKA" | "BANK_TRANSFER";
  userId: string | null;
  accountType: "INDIVIDUAL" | "CORPORATE" | null;
  customerName: string;
  fromQuote: boolean;
  items: Array<{
    productId: string;
    productName: string;
    quantity: number;
    lineTotal: Money;
  }>;
};

export type Breakdown = {
  key: string;
  label: string;
  orders: number;
  total: Kurus;
};

export type SalesSummary = {
  orders: number;
  /** KDV dahil */
  gross: Kurus;
  /** KDV hariç */
  net: Kurus;
  tax: Kurus;
  /** KDV dahil ortalama sipariş tutarı */
  average: Kurus;
  /** Satılan toplam adet (yaka ipi + kart, tüm kalemler) */
  units: number;
  series: Bucket[];
  byProduct: Array<{
    productId: string;
    name: string;
    quantity: number;
    total: Kurus;
    orders: number;
  }>;
  byCustomerType: Breakdown[];
  byPaymentMethod: Breakdown[];
  bySource: Breakdown[];
  topCustomers: Array<{
    key: string;
    name: string;
    orders: number;
    total: Kurus;
  }>;
};

const CUSTOMER_TYPE_LABEL = {
  CORPORATE: "Kurumsal",
  INDIVIDUAL: "Bireysel",
  GUEST: "Üyeliksiz",
} as const;

export const PAYMENT_METHOD_LABEL = {
  MOKA: "Kredi kartı",
  BANK_TRANSFER: "Havale / EFT",
} as const;

function addTo(map: Map<string, Breakdown>, key: string, label: string, total: Kurus) {
  const row = map.get(key) ?? { key, label, orders: 0, total: 0 };
  row.orders += 1;
  row.total += total;
  map.set(key, row);
}

function sortedByTotal<T extends { total: Kurus }>(rows: Iterable<T>) {
  return [...rows].sort((a, b) => b.total - a.total);
}

export function summarizeSales(
  rows: SaleRow[],
  period: Pick<Period, "start" | "end" | "granularity">,
): SalesSummary {
  const series = emptyBuckets(period);
  const seriesIndex = new Map(series.map((bucket) => [bucket.key, bucket]));
  const products = new Map<string, SalesSummary["byProduct"][number]>();
  const customerTypes = new Map<string, Breakdown>();
  const methods = new Map<string, Breakdown>();
  const sources = new Map<string, Breakdown>();
  const customers = new Map<string, SalesSummary["topCustomers"][number]>();

  let gross = 0;
  let tax = 0;
  let units = 0;

  for (const row of rows) {
    const total = toKurus(row.grandTotal);
    gross += total;
    tax += toKurus(row.taxAmount);

    const bucket = seriesIndex.get(bucketKey(row.paidAt, period.granularity));
    if (bucket) {
      bucket.total += total;
      bucket.orders += 1;
    }

    const type = row.accountType ?? "GUEST";
    addTo(customerTypes, type, CUSTOMER_TYPE_LABEL[type], total);
    addTo(methods, row.paymentMethod, PAYMENT_METHOD_LABEL[row.paymentMethod], total);
    addTo(
      sources,
      row.fromQuote ? "quote" : "site",
      row.fromQuote ? "Tekliften" : "Siteden",
      total,
    );

    const customerKey = row.userId ?? `misafir:${row.customerName}`;
    const customer = customers.get(customerKey) ?? {
      key: customerKey,
      name: row.customerName,
      orders: 0,
      total: 0,
    };
    customer.orders += 1;
    customer.total += total;
    customers.set(customerKey, customer);

    const seenInOrder = new Set<string>();
    for (const item of row.items) {
      units += item.quantity;
      const product = products.get(item.productId) ?? {
        productId: item.productId,
        name: item.productName,
        quantity: 0,
        total: 0,
        orders: 0,
      };
      product.quantity += item.quantity;
      product.total += toKurus(item.lineTotal);
      if (!seenInOrder.has(item.productId)) product.orders += 1;
      seenInOrder.add(item.productId);
      products.set(item.productId, product);
    }
  }

  return {
    orders: rows.length,
    gross,
    tax,
    net: gross - tax,
    average: rows.length ? Math.round(gross / rows.length) : 0,
    units,
    series,
    byProduct: sortedByTotal(products.values()),
    byCustomerType: sortedByTotal(customerTypes.values()),
    byPaymentMethod: sortedByTotal(methods.values()),
    bySource: sortedByTotal(sources.values()),
    topCustomers: sortedByTotal(customers.values()).slice(0, 10),
  };
}

/**
 * Dönemde satış yapılan üyelerden kaçı ilk kez alıyor. `firstPaidAt`: her
 * üyenin tüm zamanlardaki ilk ödemeli siparişinin tarihi.
 */
export function newVsReturning(
  rows: Pick<SaleRow, "userId">[],
  firstPaidAt: Map<string, Date>,
  periodStart: Date,
) {
  const buyers = new Set(rows.map((row) => row.userId).filter((id): id is string => Boolean(id)));
  let fresh = 0;
  for (const id of buyers) {
    const first = firstPaidAt.get(id);
    if (!first || first >= periodStart) fresh += 1;
  }
  return { buyers: buyers.size, new: fresh, returning: buyers.size - fresh };
}

/** Önceki döneme göre değişim yüzdesi; önceki dönem 0 ise karşılaştırılamaz (null) */
export function changePercent(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

/** Pay yüzdesi, bir ondalık */
export function share(part: number, whole: number): number {
  if (!whole) return 0;
  return Math.round((part / whole) * 1000) / 10;
}

// ------------------------------------------------------------------- teklif

export type QuoteRow = {
  status: "NEW" | "CONTACTED" | "QUOTED" | "WON" | "LOST";
  orderId: string | null;
};

export const QUOTE_STATUS_LABEL = {
  NEW: "Yeni",
  CONTACTED: "Görüşüldü",
  QUOTED: "Teklif verildi",
  WON: "Kazanıldı",
  LOST: "Kaybedildi",
} as const;

export function summarizeQuotes(rows: QuoteRow[]) {
  const byStatus = Object.fromEntries(
    Object.keys(QUOTE_STATUS_LABEL).map((status) => [status, 0]),
  ) as Record<QuoteRow["status"], number>;
  let converted = 0;
  for (const row of rows) {
    byStatus[row.status] += 1;
    if (row.orderId) converted += 1;
  }
  // Sonuçlanan = siparişe dönen ya da kaybedilen. Henüz görüşülenler oranı
  // düşürmesin diye ayrıca gösterilir.
  const closed = converted + rows.filter((row) => !row.orderId && row.status === "LOST").length;
  return {
    total: rows.length,
    byStatus,
    converted,
    open: rows.length - closed,
    conversionRate: share(converted, rows.length),
    closedConversionRate: share(converted, closed),
  };
}

// -------------------------------------------------------- sepet hatırlatma

export type ReminderRow = {
  delivered: boolean;
  cartTotal: Money;
  clickedAt: Date | null;
  /** Hatırlatmaya bağlanan sipariş; ödemesi alınmadıysa paidAt boş */
  order: { grandTotal: Money; paidAt: Date | null; status: string } | null;
};

/**
 * Dönemde gönderilen hatırlatmalar ve sonuçları. "Kazanılan satış" yalnızca
 * ödemesi alınmış, iptal edilmemiş siparişler; ödeme bekleyenler ayrı sayılır.
 */
export function summarizeReminders(rows: ReminderRow[]) {
  const delivered = rows.filter((row) => row.delivered);
  const ordered = delivered.filter((row) => row.order && row.order.status !== "CANCELLED");
  const paid = ordered.filter((row) => row.order!.paidAt);
  return {
    sent: delivered.length,
    failed: rows.length - delivered.length,
    cartValue: delivered.reduce((sum, row) => sum + toKurus(row.cartTotal), 0),
    clicked: delivered.filter((row) => row.clickedAt).length,
    ordered: ordered.length,
    paid: paid.length,
    recovered: paid.reduce((sum, row) => sum + toKurus(row.order!.grandTotal), 0),
    conversionRate: share(ordered.length, delivered.length),
  };
}

// --------------------------------------------------------------- operasyon

export type FulfilmentRow = {
  paidAt: Date | null;
  deliveredAt: Date;
  /** Tahmini kargoya veriliş (üretim başlarken hesaplanır, bkz. production.ts) */
  promisedAt: Date | null;
  /** İlk kolinin kargoya verildiği an */
  shippedAt: Date | null;
};

export type ProofTimelineRow = {
  /** Sipariş durum geçmişi, eskiden yeniye */
  events: Array<{ status: string; createdAt: Date }>;
};

function median(values: number[]) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function roundDays(ms: number | null) {
  return ms === null ? null : Math.round((ms / DAY_MS) * 10) / 10;
}

/**
 * Teslim edilen siparişler: ödemeden teslime geçen süre (medyan, gün) ve
 * hedef tarihte kargoya verilme oranı. Hedef gün, Türkiye saatiyle o günün
 * sonuna kadar zamanında sayılır. (Teslim süresi kargo firmasına bağlı;
 * bizim elimizdeki kargoya veriliş ölçülür.)
 */
export function summarizeFulfilment(rows: FulfilmentRow[]) {
  const leadTimes = rows
    .filter((row): row is FulfilmentRow & { paidAt: Date } => row.paidAt !== null)
    .map((row) => row.deliveredAt.getTime() - row.paidAt.getTime())
    .filter((ms) => ms >= 0);

  const promised = rows.filter((row) => row.promisedAt && row.shippedAt);
  const onTime = promised.filter((row) => {
    const { y, m, d } = trDate(row.promisedAt!);
    return row.shippedAt! < trStartOf(y, m, d + 1);
  }).length;

  return {
    delivered: rows.length,
    medianLeadDays: roundDays(median(leadTimes)),
    withPromise: promised.length,
    onTime,
    onTimeRate: promised.length ? share(onTime, promised.length) : null,
  };
}

/**
 * Baskı onayı: ilk görselin gönderilmesinden onaya geçen süre (medyan, gün)
 * ve onaydan önce en az bir revizyon istenen siparişlerin payı.
 */
export function summarizeProofs(rows: ProofTimelineRow[]) {
  const durations: number[] = [];
  let revised = 0;
  for (const { events } of rows) {
    const approvedIndex = events.findIndex((event) => event.status === "PROOF_APPROVED");
    if (approvedIndex < 0) continue;
    const before = events.slice(0, approvedIndex);
    const firstSent = before.find((event) => event.status === "PROOF_SENT");
    if (firstSent) {
      durations.push(events[approvedIndex]!.createdAt.getTime() - firstSent.createdAt.getTime());
    }
    if (before.some((event) => event.status === "REVISION_REQUESTED")) revised += 1;
  }
  const approved = rows.filter((row) =>
    row.events.some((e) => e.status === "PROOF_APPROVED"),
  ).length;
  return {
    approved,
    medianApprovalDays: roundDays(median(durations)),
    revised,
    revisionRate: approved ? share(revised, approved) : null,
  };
}

// ---------------------------------------------------------------------- CSV

/** Excel'in Türkçe ayarlarıyla doğrudan açılan CSV: noktalı virgül, BOM, virgüllü ondalık */
export function toCsv(rows: Array<Array<string | number | null | undefined>>): string {
  const cell = (value: string | number | null | undefined) => {
    if (value === null || value === undefined) return "";
    let text = typeof value === "number" ? String(value).replace(".", ",") : value;
    // Formül enjeksiyonu: =, +, -, @ ile başlayan metin Excel'de formül olarak çalışır
    if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return "﻿" + rows.map((row) => row.map(cell).join(";")).join("\r\n") + "\r\n";
}
