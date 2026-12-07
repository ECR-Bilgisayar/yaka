import { toKurus, toLira, applyDiscount, type Kurus } from "@/lib/money";

/**
 * Fiyat motoru.
 *
 * Mustafa Bey'in kararı: fiyatlar admin panelinden girilecek, kod içinde sabit
 * fiyat tutulmayacak. Bu yüzden motor iki kaynaktan besleniyor:
 *
 *   1. PriceTier   → adet kademesine göre birim fiyat (50-100, 100-250, …)
 *   2. OptionValue → seçeneğe göre adet başına fark (unitPriceDelta) ve
 *                    sipariş başına sabit ek ücret (setupFee)
 *
 * Tek/çift kanca ve tek/çift yüz baskı fiyatı etkilediği için ikisi de birer
 * OptionValue; farkları panelden girilir.
 */

export type PriceTierInput = {
  minQuantity: number;
  maxQuantity: number | null;
  unitPrice: unknown; // Decimal | string | number
  requiresQuote: boolean;
};

export type SelectedOptionInput = {
  optionCode: string;
  optionLabel: string;
  valueCode: string;
  valueLabel: string;
  unitPriceDelta: unknown;
  setupFee: unknown;
};

export type PriceInput = {
  quantity: number;
  minQuantity: number;
  tiers: PriceTierInput[];
  selectedOptions: SelectedOptionInput[];
  /** Müşteriye özel indirim yüzdesi (cari çalışılan kurumsal hesaplar) */
  discountRate?: number | null;
  /** Panel: bu adedin üstünde fiyat gösterilmez, teklif formuna yönlendirilir */
  quoteAboveQuantity?: number | null;
};

export type PriceBreakdown = {
  /** Kademeden gelen ham birim fiyat (kuruş) */
  baseUnitPrice: Kurus;
  /** Seçeneklerden gelen adet başına toplam fark (kuruş) */
  optionUnitDelta: Kurus;
  /** İndirim öncesi nihai birim fiyat (kuruş) */
  unitPrice: Kurus;
  /** Sipariş başına sabit ücretler — kalıp/kurulum (kuruş) */
  setupTotal: Kurus;
  /** quantity × unitPrice + setupTotal (kuruş) */
  subtotal: Kurus;
  discountAmount: Kurus;
  /** İndirim sonrası satır toplamı (kuruş) */
  lineTotal: Kurus;
  appliedTier: PriceTierInput | null;
  /** Bu adette sitede fiyat gösterilmiyor, teklif formuna yönlendirilecek */
  requiresQuote: boolean;
  /** Adet minimumun altında — sipariş verilemez */
  belowMinimum: boolean;
  /** Fiyat kademeleri henüz panelden girilmemiş */
  missingTiers: boolean;
};

/** Verilen adede uyan fiyat kademesini bulur. */
export function resolveTier(
  tiers: PriceTierInput[],
  quantity: number,
): PriceTierInput | null {
  const sorted = [...tiers].sort((a, b) => a.minQuantity - b.minQuantity);
  let match: PriceTierInput | null = null;
  for (const tier of sorted) {
    if (quantity < tier.minQuantity) continue;
    if (tier.maxQuantity !== null && quantity > tier.maxQuantity) continue;
    match = tier;
  }
  // Uyan kademe yoksa null: fiyat yok → sepet ve sayfa teklife yönlendirir.
  // (Eskiden üst sınırsız kademeye düşülüyordu; panelden ara kademe
  // silinince o aralıktaki adetler en ucuz fiyattan sipariş edilebiliyordu.
  // Üst sınırsız kademeyi aşan adet zaten o kademeye uyar.)
  return match;
}

export function calculatePrice(input: PriceInput): PriceBreakdown {
  const { quantity, minQuantity, tiers, selectedOptions } = input;

  const belowMinimum = quantity < minQuantity;
  const tier = resolveTier(tiers, quantity);

  const baseUnitPrice = tier ? toKurus(tier.unitPrice) : 0;

  let optionUnitDelta = 0;
  let setupTotal = 0;
  for (const option of selectedOptions) {
    optionUnitDelta += toKurus(option.unitPriceDelta);
    setupTotal += toKurus(option.setupFee);
  }

  const unitPrice = baseUnitPrice + optionUnitDelta;
  const subtotal = unitPrice * quantity + setupTotal;

  const discountRate = input.discountRate ?? 0;
  const lineTotal = applyDiscount(subtotal, discountRate);

  return {
    baseUnitPrice,
    optionUnitDelta,
    unitPrice,
    setupTotal,
    subtotal,
    discountAmount: subtotal - lineTotal,
    lineTotal,
    appliedTier: tier,
    requiresQuote:
      (tier?.requiresQuote ?? false) ||
      (input.quoteAboveQuantity != null &&
        input.quoteAboveQuantity > 0 &&
        quantity > input.quoteAboveQuantity),
    belowMinimum,
    missingTiers: tiers.length === 0,
  };
}

export type OrderTotalsInput = {
  /** Satır toplamları (kuruş) */
  lineTotals: Kurus[];
  shippingCost?: Kurus;
  /** KDV oranı, yüzde. Panelden yönetilir. */
  taxRate: number;
};

export type OrderTotals = {
  subtotal: Kurus;
  shippingCost: Kurus;
  taxAmount: Kurus;
  grandTotal: Kurus;
};

/**
 * Sipariş toplamı. Fiyatlar KDV hariç tutulduğu için KDV en sonda,
 * kargo dahil matrah üzerinden hesaplanır.
 */
export function calculateOrderTotals(input: OrderTotalsInput): OrderTotals {
  const subtotal = input.lineTotals.reduce((sum, value) => sum + value, 0);
  const shippingCost = input.shippingCost ?? 0;
  const taxable = subtotal + shippingCost;
  const taxAmount = Math.round((taxable * input.taxRate) / 100);

  return {
    subtotal,
    shippingCost,
    taxAmount,
    grandTotal: taxable + taxAmount,
  };
}

/** Prisma'ya Decimal kolonlarına yazmak için kuruş → TL çevirisi */
export function breakdownToDecimals(breakdown: PriceBreakdown) {
  return {
    unitPrice: toLira(breakdown.unitPrice),
    setupFee: toLira(breakdown.setupTotal),
    lineTotal: toLira(breakdown.lineTotal),
  };
}
