import { prisma } from "@/lib/prisma";
import { calculatePrice, calculateOrderTotals, type SelectedOptionInput } from "@/lib/pricing";
import { readNumber, readText, loadSettings, taxRate } from "@/lib/settings";
import { toKurus, type Kurus } from "@/lib/money";

/**
 * Sepet okuma ve fiyatlama.
 *
 * Fiyat hiçbir zaman istemciden gelmiyor: sepette tutulan tek şey ürün, adet ve
 * seçilen seçenek kodları. Tutar her görüntülemede veritabanındaki güncel
 * kademe ve seçenek farklarından yeniden hesaplanıyor. Böylece panelden fiyat
 * değiştiğinde bekleyen sepetler de doğru tutarı gösteriyor.
 */

export type StoredOption = {
  optionCode: string;
  optionLabel: string;
  valueCode: string;
  valueLabel: string;
};

export type PricedCartItem = {
  id: string;
  productId: string;
  productName: string;
  productSlug: string;
  productKind: string;
  printWidthMm: number | null;
  printHeightMm: number | null;
  quantity: number;
  minQuantity: number;
  quantityStep: number;
  options: StoredOption[];
  designUpload: {
    id: string;
    originalName: string;
    url: string;
    mimeType: string;
    isValid: boolean | null;
  } | null;
  customerNote: string | null;
  unitPrice: Kurus;
  setupTotal: Kurus;
  lineTotal: Kurus;
  /** Fiyatı yayınlanmamış ya da teklife ayrılmış kalem */
  requiresQuote: boolean;
};

export type PricedCart = {
  items: PricedCartItem[];
  subtotal: Kurus;
  shippingCost: Kurus;
  taxRate: number;
  taxAmount: Kurus;
  grandTotal: Kurus;
  /** En az bir kalem teklif gerektiriyorsa sipariş verilemez */
  hasQuoteItems: boolean;
  /** Panel › Kargo açıklaması (ör. "İstanbul içi elden teslim için bize yazın") */
  shippingNote: string | null;
};

/** Ara toplama uyan kargo kuralını bulur; kural yoksa kargo ücretsizdir. */
export async function resolveShipping(subtotal: Kurus): Promise<Kurus> {
  const rates = await prisma.shippingRate.findMany({
    where: { isActive: true },
    orderBy: { minSubtotal: "asc" },
  });

  const lira = subtotal / 100;
  const match = rates.find((rate) => {
    const min = Number(rate.minSubtotal);
    const max = rate.maxSubtotal === null ? null : Number(rate.maxSubtotal);
    return lira >= min && (max === null || lira <= max);
  });

  return match ? toKurus(match.fee) : 0;
}

export async function getPricedCart(userId: string): Promise<PricedCart> {
  const [cart, settings, customer] = await Promise.all([
    prisma.cart.findUnique({
      where: { userId },
      include: {
        items: {
          orderBy: { createdAt: "asc" },
          include: {
            designUpload: true,
            product: { include: { priceTiers: { orderBy: { minQuantity: "asc" } } } },
          },
        },
      },
    }),
    loadSettings(["tax_rate", "quote_threshold_quantity", "shipping_note"]),
    prisma.user.findUnique({ where: { id: userId }, select: { discountRate: true } }),
  ]);

  const rate = taxRate(settings);
  const discountRate = customer?.discountRate === null ? null : Number(customer?.discountRate ?? 0);

  if (!cart || cart.items.length === 0) {
    return {
      items: [],
      subtotal: 0,
      shippingCost: 0,
      taxRate: rate,
      shippingNote: readText(settings, "shipping_note"),
      taxAmount: 0,
      grandTotal: 0,
      hasQuoteItems: false,
    };
  }

  // Seçenek fiyatları kodlara göre tek seferde okunur
  const valueCodes = cart.items.flatMap((item) =>
    (item.selectedOptions as unknown as StoredOption[]).map((option) => option.valueCode),
  );
  const optionValues = await prisma.optionValue.findMany({
    where: { code: { in: valueCodes.length ? valueCodes : ["-"] } },
    include: { option: { select: { code: true, label: true } } },
  });

  const items: PricedCartItem[] = cart.items.map((item) => {
    const stored = (item.selectedOptions as unknown as StoredOption[]) ?? [];

    const selected: SelectedOptionInput[] = stored.map((option) => {
      const match = optionValues.find(
        (value) => value.code === option.valueCode && value.option.code === option.optionCode,
      );
      return {
        optionCode: option.optionCode,
        optionLabel: match?.option.label ?? option.optionLabel,
        valueCode: option.valueCode,
        valueLabel: match?.label ?? option.valueLabel,
        unitPriceDelta: match?.unitPriceDelta ?? 0,
        setupFee: match?.setupFee ?? 0,
      };
    });

    const breakdown = calculatePrice({
      quantity: item.quantity,
      minQuantity: item.product.minQuantity,
      tiers: item.product.priceTiers.map((tier) => ({
        minQuantity: tier.minQuantity,
        maxQuantity: tier.maxQuantity,
        unitPrice: tier.unitPrice,
        requiresQuote: tier.requiresQuote,
      })),
      selectedOptions: selected,
      discountRate,
      quoteAboveQuantity: readNumber(settings, "quote_threshold_quantity"),
    });

    return {
      id: item.id,
      productId: item.productId,
      productName: item.product.name,
      productSlug: item.product.slug,
      productKind: item.product.kind,
      printWidthMm:
        item.product.printWidthMm === null ? null : Number(item.product.printWidthMm),
      printHeightMm:
        item.product.printHeightMm === null ? null : Number(item.product.printHeightMm),
      quantity: item.quantity,
      minQuantity: item.product.minQuantity,
      quantityStep: item.product.quantityStep,
      options: selected.map((option) => ({
        optionCode: option.optionCode,
        optionLabel: option.optionLabel,
        valueCode: option.valueCode,
        valueLabel: option.valueLabel,
      })),
      designUpload: item.designUpload
        ? {
            id: item.designUpload.id,
            originalName: item.designUpload.originalName,
            url: item.designUpload.url,
            mimeType: item.designUpload.mimeType,
            isValid: item.designUpload.isValid,
          }
        : null,
      customerNote: item.customerNote,
      unitPrice: breakdown.unitPrice,
      setupTotal: breakdown.setupTotal,
      lineTotal: breakdown.lineTotal,
      requiresQuote:
        breakdown.requiresQuote || breakdown.missingTiers || breakdown.baseUnitPrice === 0,
    };
  });

  const priceable = items.filter((item) => !item.requiresQuote);
  const subtotal = priceable.reduce((sum, item) => sum + item.lineTotal, 0);
  const shippingCost = await resolveShipping(subtotal);

  const totals = calculateOrderTotals({
    lineTotals: priceable.map((item) => item.lineTotal),
    shippingCost,
    taxRate: rate,
  });

  return {
    items,
    subtotal: totals.subtotal,
    shippingCost: totals.shippingCost,
    taxRate: rate,
    shippingNote: readText(settings, "shipping_note"),
    taxAmount: totals.taxAmount,
    grandTotal: totals.grandTotal,
    hasQuoteItems: items.some((item) => item.requiresQuote),
  };
}

/** Üst menüdeki rozet için hafif sayım */
export async function getCartCount(userId: string) {
  const cart = await prisma.cart.findUnique({
    where: { userId },
    select: { _count: { select: { items: true } } },
  });
  return cart?._count.items ?? 0;
}
