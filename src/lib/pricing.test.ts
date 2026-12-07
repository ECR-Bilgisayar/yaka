import { test } from "node:test";
import assert from "node:assert/strict";

import {
  calculateOrderTotals,
  calculatePrice,
  resolveTier,
  type PriceTierInput,
} from "./pricing";

/** Seed'deki varsayılan kademe sınırları, örnek fiyatlarla */
const TIERS: PriceTierInput[] = [
  {
    minQuantity: 50,
    maxQuantity: 100,
    unitPrice: "28.50",
    requiresQuote: false,
  },
  {
    minQuantity: 101,
    maxQuantity: 250,
    unitPrice: "24.00",
    requiresQuote: false,
  },
  {
    minQuantity: 251,
    maxQuantity: 500,
    unitPrice: "21.00",
    requiresQuote: false,
  },
  {
    minQuantity: 501,
    maxQuantity: 1000,
    unitPrice: "18.00",
    requiresQuote: false,
  },
  { minQuantity: 1001, maxQuantity: null, unitPrice: "0", requiresQuote: true },
];

const price = (
  quantity: number,
  extra: Partial<Parameters<typeof calculatePrice>[0]> = {},
) =>
  calculatePrice({
    quantity,
    minQuantity: 50,
    tiers: TIERS,
    selectedOptions: [],
    ...extra,
  });

// ---------------------------------------------------------------- kademe

test("resolveTier: kademe sınırları dahil", () => {
  assert.equal(resolveTier(TIERS, 50)?.minQuantity, 50);
  assert.equal(resolveTier(TIERS, 100)?.minQuantity, 50);
  assert.equal(resolveTier(TIERS, 101)?.minQuantity, 101);
  assert.equal(resolveTier(TIERS, 1000)?.minQuantity, 501);
  assert.equal(resolveTier(TIERS, 1001)?.minQuantity, 1001);
  assert.equal(resolveTier(TIERS, 50_000)?.minQuantity, 1001);
});

test("resolveTier: kademeler sırasız gelse de doğru kademe", () => {
  assert.equal(resolveTier([...TIERS].reverse(), 300)?.minQuantity, 251);
});

test("resolveTier: hiçbir kademeye uymayan adet için kademe YOK (en ucuz fiyat uygulanmaz)", () => {
  // Minimumun altı
  assert.equal(resolveTier(TIERS, 10), null);
  // Panelden ara kademe silinmiş: 101–250 yok
  const withGap = TIERS.filter((tier) => tier.minQuantity !== 101);
  assert.equal(resolveTier(withGap, 120), null);
  // Üst sınırsız kademe yokken en üst kademeyi aşan adet
  const bounded = TIERS.filter((tier) => tier.maxQuantity !== null);
  assert.equal(resolveTier(bounded, 5000), null);
});

test("calculatePrice: kademe yoksa fiyat sıfır → sepet teklife yönlendirir", () => {
  // Üst sınırsız kademeye de fiyat girilmiş, gerçekçi durum: boşluktaki adet
  // bu en ucuz fiyatı ALMAMALI
  const withGap = TIERS.filter((tier) => tier.minQuantity !== 101).map(
    (tier) =>
      tier.maxQuantity === null
        ? { ...tier, unitPrice: "15.00", requiresQuote: false }
        : tier,
  );
  const breakdown = calculatePrice({
    quantity: 120,
    minQuantity: 50,
    tiers: withGap,
    selectedOptions: [],
  });
  assert.equal(breakdown.baseUnitPrice, 0);
  assert.equal(breakdown.lineTotal, 0);
});

// ---------------------------------------------------------------- tutarlar

test("DURUM.md'deki doğrulanmış örnek: 50 × 28,50 + %20 KDV = 1.710,00", () => {
  const breakdown = price(50);
  assert.equal(breakdown.unitPrice, 2850);
  assert.equal(breakdown.lineTotal, 142500);
  const totals = calculateOrderTotals({
    lineTotals: [breakdown.lineTotal],
    taxRate: 20,
  });
  assert.equal(totals.taxAmount, 28500);
  assert.equal(totals.grandTotal, 171000);
});

test("DURUM.md'deki doğrulanmış örnek: 101 adet 24,00 kademesine düşer → 2.908,80", () => {
  const breakdown = price(101);
  assert.equal(breakdown.appliedTier?.minQuantity, 101);
  const totals = calculateOrderTotals({
    lineTotals: [breakdown.lineTotal],
    taxRate: 20,
  });
  assert.equal(totals.grandTotal, 290880);
});

test("seçenek farkı adet başına, kurulum bedeli sipariş başına eklenir", () => {
  const breakdown = price(200, {
    selectedOptions: [
      {
        optionCode: "width",
        optionLabel: "Genişlik",
        valueCode: "25mm",
        valueLabel: "25 mm",
        unitPriceDelta: "1.50",
        setupFee: 0,
      },
      {
        optionCode: "print_side",
        optionLabel: "Baskı yüzü",
        valueCode: "double",
        valueLabel: "Çift",
        unitPriceDelta: "2.25",
        setupFee: "150",
      },
    ],
  });
  assert.equal(breakdown.baseUnitPrice, 2400);
  assert.equal(breakdown.optionUnitDelta, 375);
  assert.equal(breakdown.unitPrice, 2775);
  assert.equal(breakdown.setupTotal, 15000);
  assert.equal(breakdown.subtotal, 2775 * 200 + 15000);
});

test("müşteri indirimi satır toplamına (kurulum dahil) uygulanır", () => {
  const breakdown = price(100, { discountRate: 10 });
  assert.equal(breakdown.subtotal, 285000);
  assert.equal(breakdown.lineTotal, 256500);
  assert.equal(breakdown.discountAmount, 28500);
});

test("teklif kademesi ve minimum altı işaretlenir", () => {
  assert.equal(price(2000).requiresQuote, true);
  assert.equal(price(49).belowMinimum, true);
  assert.equal(price(50).belowMinimum, false);
  assert.equal(
    calculatePrice({
      quantity: 50,
      minQuantity: 50,
      tiers: [],
      selectedOptions: [],
    }).missingTiers,
    true,
  );
});

test("KDV kargo dahil matrah üzerinden, kuruşa yuvarlanır", () => {
  const totals = calculateOrderTotals({
    lineTotals: [100001, 33333],
    shippingCost: 4999,
    taxRate: 20,
  });
  assert.equal(totals.subtotal, 133334);
  assert.equal(totals.taxAmount, Math.round((133334 + 4999) * 0.2));
  assert.equal(totals.grandTotal, 133334 + 4999 + totals.taxAmount);
});

test("tutar hesabında kayan nokta hatası yok: 1000 × 0,10 tam 100,00", () => {
  const breakdown = calculatePrice({
    quantity: 1000,
    minQuantity: 1,
    tiers: [
      {
        minQuantity: 1,
        maxQuantity: null,
        unitPrice: 0.1,
        requiresQuote: false,
      },
    ],
    selectedOptions: [],
  });
  assert.equal(breakdown.lineTotal, 10000);
});
