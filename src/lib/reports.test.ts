import { test } from "node:test";
import assert from "node:assert/strict";

import {
  changePercent,
  emptyBuckets,
  newVsReturning,
  resolvePeriod,
  summarizeFulfilment,
  summarizeProofs,
  summarizeQuotes,
  summarizeSales,
  toCsv,
  trStartOf,
  type SaleRow,
} from "./reports";

// 7 Aralık 2026, Türkiye saatiyle 01:30 (UTC 6 Aralık 22:30)
const NOW = new Date("2026-12-06T22:30:00Z");

test("dönem: bu ay Türkiye saatine göre, önceki dönem geçen ayın aynı günleri", () => {
  const period = resolvePeriod({}, NOW);
  assert.equal(period.preset, "bu-ay");
  assert.equal(period.start.toISOString(), "2026-11-30T21:00:00.000Z"); // 1 Aralık 00:00 TR
  assert.equal(period.end.toISOString(), "2026-12-07T21:00:00.000Z"); // 8 Aralık 00:00 TR
  assert.equal(period.from, "2026-12-01");
  assert.equal(period.to, "2026-12-07");
  assert.equal(period.previous.start.toISOString(), "2026-10-31T21:00:00.000Z");
  assert.equal(period.previous.end.toISOString(), "2026-11-07T21:00:00.000Z");
  assert.equal(period.granularity, "day");
});

test("dönem: hazır seçenekler", () => {
  const last = resolvePeriod({ donem: "gecen-ay" }, NOW);
  assert.equal(last.from, "2026-11-01");
  assert.equal(last.to, "2026-11-30");
  assert.equal(last.previous.start.getTime(), trStartOf(2026, 10).getTime());

  const thirty = resolvePeriod({ donem: "son-30" }, NOW);
  assert.equal(thirty.from, "2026-11-08");
  assert.equal(thirty.to, "2026-12-07");

  const year = resolvePeriod({ donem: "bu-yil" }, NOW);
  assert.equal(year.from, "2026-01-01");
  assert.equal(year.granularity, "month");
  assert.equal(year.previous.end.getTime(), trStartOf(2025, 12, 8).getTime());

  // 31 Mart'ta "bu ay" → önceki dönem 1–28 Şubat (taşmaz)
  const march = resolvePeriod({}, new Date("2026-03-31T10:00:00Z"));
  assert.equal(march.previous.end.getTime(), trStartOf(2026, 3, 1).getTime());
});

test("dönem: özel aralık; ters tarih düzeltilir, geçersiz girdi bu aya düşer", () => {
  const custom = resolvePeriod(
    { donem: "ozel", bas: "2026-11-20", bit: "2026-11-10" },
    NOW,
  );
  assert.equal(custom.preset, "ozel");
  assert.equal(custom.from, "2026-11-10");
  assert.equal(custom.to, "2026-11-20");
  assert.equal(custom.previous.end.getTime(), custom.start.getTime());
  assert.equal(
    custom.previous.start.getTime(),
    custom.start.getTime() - (custom.end.getTime() - custom.start.getTime()),
  );

  assert.equal(
    resolvePeriod({ donem: "ozel", bas: "2026-02-30", bit: "2026-03-01" }, NOW)
      .preset,
    "bu-ay",
  );
  assert.equal(resolvePeriod({ donem: "hepsi" }, NOW).preset, "bu-ay");

  const huge = resolvePeriod(
    { donem: "ozel", bas: "2000-01-01", bit: "2026-12-01" },
    NOW,
  );
  assert.ok(
    (huge.end.getTime() - huge.start.getTime()) / 86_400_000 <= 3 * 366,
  );
});

test("dilimler: satışı olmayan günler de yer alır; aylık dilim", () => {
  const days = emptyBuckets(resolvePeriod({}, NOW));
  assert.equal(days.length, 7);
  assert.equal(days[0]!.label, "1 Aralık");

  const months = emptyBuckets(resolvePeriod({ donem: "bu-yil" }, NOW));
  assert.equal(months.length, 12);
  assert.equal(months[11]!.label, "Aralık 2026");
});

function sale(overrides: Partial<SaleRow>): SaleRow {
  return {
    id: "o",
    orderNumber: "YI-1",
    paidAt: new Date("2026-12-02T09:00:00Z"),
    grandTotal: "1200.00",
    taxAmount: "200.00",
    paymentMethod: "MOKA",
    userId: "u1",
    accountType: "CORPORATE",
    customerName: "Acme",
    fromQuote: false,
    items: [
      {
        productId: "p1",
        productName: "Yaka ipi",
        quantity: 100,
        lineTotal: "1000.00",
      },
    ],
    ...overrides,
  };
}

test("satış özeti: toplamlar, gün dilimi (gece yarısı TR), dağılımlar", () => {
  const period = resolvePeriod({}, NOW);
  const summary = summarizeSales(
    [
      sale({ id: "a" }),
      // TR saatiyle 3 Aralık 00:30 → 3 Aralık dilimine düşmeli (UTC'de 2 Aralık)
      sale({
        id: "b",
        paidAt: new Date("2026-12-02T21:30:00Z"),
        grandTotal: "600.00",
        taxAmount: "100.00",
        paymentMethod: "BANK_TRANSFER",
        userId: null,
        accountType: null,
        customerName: "Misafir",
        fromQuote: true,
        items: [
          {
            productId: "p2",
            productName: "Kart",
            quantity: 50,
            lineTotal: "300.00",
          },
          {
            productId: "p2",
            productName: "Kart",
            quantity: 50,
            lineTotal: "200.00",
          },
        ],
      }),
      sale({ id: "c", grandTotal: "0.10", taxAmount: "0.02", items: [] }),
    ],
    period,
  );

  assert.equal(summary.orders, 3);
  assert.equal(summary.gross, 180010);
  assert.equal(summary.tax, 30002);
  assert.equal(summary.net, 150008);
  assert.equal(summary.average, 60003);
  assert.equal(summary.units, 200);

  const byDay = Object.fromEntries(summary.series.map((b) => [b.key, b.total]));
  assert.equal(byDay["2026-12-02"], 120010);
  assert.equal(byDay["2026-12-03"], 60000);
  assert.equal(
    summary.series.reduce((s, b) => s + b.total, 0),
    summary.gross,
  );

  assert.deepEqual(
    summary.byProduct.map((p) => [p.name, p.quantity, p.total, p.orders]),
    [
      ["Yaka ipi", 100, 100000, 1],
      ["Kart", 100, 50000, 1], // aynı siparişte iki kalem → 1 sipariş
    ],
  );
  assert.deepEqual(
    summary.byCustomerType.map((r) => [r.label, r.orders]),
    [
      ["Kurumsal", 2],
      ["Üyeliksiz", 1],
    ],
  );
  assert.deepEqual(
    summary.byPaymentMethod.map((r) => r.key),
    ["MOKA", "BANK_TRANSFER"],
  );
  assert.deepEqual(
    summary.bySource.find((r) => r.key === "quote")?.total,
    60000,
  );
  assert.deepEqual(summary.topCustomers[0], {
    key: "u1",
    name: "Acme",
    orders: 2,
    total: 120010,
  });
});

test("boş dönem: sıfırlar, sıfıra bölme yok", () => {
  const summary = summarizeSales([], resolvePeriod({}, NOW));
  assert.equal(summary.average, 0);
  assert.equal(summary.byProduct.length, 0);
  assert.equal(changePercent(100, 0), null);
  assert.equal(changePercent(150, 100), 50);
  assert.equal(changePercent(1, 3), -66.7);
});

test("yeni / tekrar eden müşteri", () => {
  const start = trStartOf(2026, 12);
  const firsts = new Map([
    ["eski", new Date("2026-05-01")],
    ["yeni", new Date("2026-12-03")],
  ]);
  assert.deepEqual(
    newVsReturning(
      [
        { userId: "eski" },
        { userId: "yeni" },
        { userId: "yeni" },
        { userId: null },
      ],
      firsts,
      start,
    ),
    { buyers: 2, new: 1, returning: 1 },
  );
});

test("teklif dönüşümü", () => {
  const result = summarizeQuotes([
    { status: "WON", orderId: "o1" },
    { status: "QUOTED", orderId: "o2" }, // siparişe dönmüş ama durumu güncellenmemiş
    { status: "LOST", orderId: null },
    { status: "NEW", orderId: null },
  ]);
  assert.equal(result.total, 4);
  assert.equal(result.converted, 2);
  assert.equal(result.conversionRate, 50);
  assert.equal(result.closedConversionRate, 66.7);
  assert.equal(result.open, 1);
  assert.equal(result.byStatus.LOST, 1);
});

test("teslim: ortanca süre; hedef gününün sonuna kadar kargoya verilen zamanında", () => {
  const result = summarizeFulfilment([
    // hedef: 10 Aralık; kargo TR 10 Aralık 23:00 → zamanında
    {
      paidAt: new Date("2026-12-01T09:00:00Z"),
      deliveredAt: new Date("2026-12-10T20:00:00Z"),
      promisedAt: new Date("2026-12-09T21:00:00Z"),
      shippedAt: new Date("2026-12-10T20:00:00Z"),
    },
    // kargo TR 11 Aralık 00:30 → geç
    {
      paidAt: new Date("2026-12-05T09:00:00Z"),
      deliveredAt: new Date("2026-12-10T21:30:00Z"),
      promisedAt: new Date("2026-12-09T21:00:00Z"),
      shippedAt: new Date("2026-12-10T21:30:00Z"),
    },
    {
      paidAt: null,
      deliveredAt: new Date("2026-12-10T09:00:00Z"),
      promisedAt: null,
      shippedAt: null,
    },
  ]);
  assert.equal(result.delivered, 3);
  assert.equal(result.withPromise, 2);
  assert.equal(result.onTime, 1);
  assert.equal(result.onTimeRate, 50);
  // 9,46 gün ve 5,52 gün → ortanca 7,5
  assert.equal(result.medianLeadDays, 7.5);
});

test("baskı onayı: ilk gönderimden onaya, revizyon oranı", () => {
  const at = (day: number) => new Date(Date.UTC(2026, 11, day));
  const result = summarizeProofs([
    {
      events: [
        { status: "PROOF_SENT", createdAt: at(1) },
        { status: "PROOF_APPROVED", createdAt: at(2) },
      ],
    },
    {
      events: [
        { status: "PROOF_SENT", createdAt: at(1) },
        { status: "REVISION_REQUESTED", createdAt: at(2) },
        { status: "PROOF_SENT", createdAt: at(3) },
        { status: "PROOF_APPROVED", createdAt: at(5) },
      ],
    },
  ]);
  assert.equal(result.approved, 2);
  assert.equal(result.medianApprovalDays, 2.5);
  assert.equal(result.revised, 1);
  assert.equal(result.revisionRate, 50);
});

test("CSV: Excel için noktalı virgül, BOM, virgüllü ondalık, formül koruması", () => {
  const csv = toCsv([
    ["Ad", "Tutar"],
    ['Acme; "A.Ş."', 1250.5],
    ["=HYPERLINK(1)", -3],
  ]);
  assert.ok(csv.startsWith("﻿"));
  assert.equal(
    csv.slice(1),
    'Ad;Tutar\r\n"Acme; ""A.Ş.""";1250,5\r\n\'=HYPERLINK(1);-3\r\n',
  );
});

test("sepet hatırlatma: gönderilemeyenler ve iptaller sayılmaz, satış yalnızca ödenenler", async () => {
  const { summarizeReminders } = await import("./reports");
  const paidAt = new Date("2026-12-03");
  const result = summarizeReminders([
    {
      delivered: true,
      cartTotal: "1200.00",
      clickedAt: paidAt,
      order: { grandTotal: "1200.00", paidAt, status: "PAYMENT_RECEIVED" },
    },
    {
      delivered: true,
      cartTotal: "600.00",
      clickedAt: null,
      order: { grandTotal: "600.00", paidAt: null, status: "AWAITING_PAYMENT" },
    },
    {
      delivered: true,
      cartTotal: "300.00",
      clickedAt: paidAt,
      order: { grandTotal: "300.00", paidAt, status: "CANCELLED" },
    },
    { delivered: true, cartTotal: null, clickedAt: null, order: null },
    { delivered: false, cartTotal: "999.00", clickedAt: null, order: null },
  ]);
  assert.deepEqual(result, {
    sent: 4,
    failed: 1,
    cartValue: 210000,
    clicked: 2,
    ordered: 2,
    paid: 1,
    recovered: 120000,
    conversionRate: 50,
  });
});
