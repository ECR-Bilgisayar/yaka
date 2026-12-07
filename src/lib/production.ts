import { trDate, trStartOf } from "@/lib/reports";

/**
 * Üretim süresi ve tahmini kargoya veriliş tarihi.
 *
 * Üretim, baskı onayı verildiği gün başlar; panelde girilen iş günü kadar
 * (ekspres seçildiyse ekspres süre) sonra kargoya verilir. İş günü:
 * Pazartesi–Cuma, Türkiye saatiyle. Resmî tatiller hesaba katılmaz.
 */

export const PRODUCTION_SPEED_OPTION = "production_speed";
export const EXPRESS_VALUE = "express";

type StoredOption = { optionCode?: string; valueCode?: string };

/** Siparişte ekspres üretim seçilmiş mi (kalemlerin seçenek kopyalarından) */
export function hasExpress(items: Array<{ selectedOptions: unknown }>): boolean {
  return items.some(
    (item) =>
      Array.isArray(item.selectedOptions) &&
      (item.selectedOptions as StoredOption[]).some(
        (option) =>
          option?.optionCode === PRODUCTION_SPEED_OPTION && option.valueCode === EXPRESS_VALUE,
      ),
  );
}

/**
 * Başlangıçtan itibaren `days` iş günü sonrası — Türkiye saatiyle o günün
 * sonu (23:59). Hafta sonu başlanan üretim pazartesi başlamış sayılır.
 */
export function addBusinessDays(from: Date, days: number): Date {
  const start = trDate(from);
  // UTC gece yarısında hafta günü hesaplamak için takvim günü
  const cursor = new Date(Date.UTC(start.y, start.m - 1, start.d));
  let remaining = Math.max(0, Math.round(days));
  while (remaining > 0) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    const weekday = cursor.getUTCDay();
    if (weekday !== 0 && weekday !== 6) remaining -= 1;
  }
  // Başlangıç hafta sonuysa ve 0 gün istendiyse de iş gününe kaydır
  while (cursor.getUTCDay() === 0 || cursor.getUTCDay() === 6) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  const end = trStartOf(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, cursor.getUTCDate() + 1);
  return new Date(end.getTime() - 60_000);
}

/** Ayarlardaki sürelere göre tahmini kargoya veriliş; süre girilmemişse null */
export function promisedShipDate(
  from: Date,
  settings: { productionDays: number | null; expressDays: number | null },
  express: boolean,
): Date | null {
  const days = express
    ? (settings.expressDays ?? settings.productionDays)
    : settings.productionDays;
  return days === null ? null : addBusinessDays(from, days);
}
