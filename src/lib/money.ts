/**
 * Para birimi yardımcıları.
 *
 * Tüm hesaplama kuruş cinsinden tam sayı ile yapılır; kayan noktalı toplama
 * hatası fiyat kademeleri çarpınca gözle görülür tutara dönüşüyor.
 * Veritabanına yazarken tekrar TL'ye (Decimal) çevrilir.
 */

export type Kurus = number;

/** Prisma Decimal, string ya da number → kuruş */
export function toKurus(value: unknown): Kurus {
  if (value === null || value === undefined) return 0;
  const n = typeof value === "number" ? value : Number(value.toString());
  if (Number.isNaN(n)) return 0;
  return Math.round(n * 100);
}

/** Kuruş → veritabanına yazılacak TL değeri */
export function toLira(kurus: Kurus): number {
  return Math.round(kurus) / 100;
}

const formatter = new Intl.NumberFormat("tr-TR", {
  style: "currency",
  currency: "TRY",
  minimumFractionDigits: 2,
});

/** Kuruş → "1.250,00 ₺" */
export function formatKurus(kurus: Kurus): string {
  return formatter.format(toLira(kurus));
}

/** TL (number/Decimal/string) → "1.250,00 ₺" */
export function formatLira(value: unknown): string {
  return formatKurus(toKurus(value));
}

/** Yüzde indirimi kuruş üzerinde uygular */
export function applyDiscount(kurus: Kurus, ratePercent: number): Kurus {
  if (!ratePercent) return kurus;
  return Math.round(kurus * (1 - ratePercent / 100));
}
