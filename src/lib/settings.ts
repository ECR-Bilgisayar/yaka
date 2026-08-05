import { prisma } from "@/lib/prisma";

/**
 * Panelden yönetilen ayarlara tipli erişim.
 *
 * Ayarların çoğu başlangıçta null — Mustafa Bey'den gelmeyi bekliyor.
 * Bu yüzden okuyucular null döndürebilir ve arayüz "değer yoksa hiç gösterme"
 * kuralına göre davranır: uydurulmuş bir teslim süresi göstermektense
 * o bölümü hiç çıkarmamak doğru.
 */

export type SettingsMap = Record<string, unknown>;

export async function loadSettings(keys?: string[]): Promise<SettingsMap> {
  const rows = await prisma.setting.findMany({
    ...(keys ? { where: { key: { in: keys } } } : {}),
    select: { key: true, value: true },
  });

  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}

export function readNumber(settings: SettingsMap, key: string): number | null {
  const value = settings[key];
  if (typeof value === "number" && Number.isFinite(value)) return value;
  return null;
}

export function readBoolean(settings: SettingsMap, key: string, fallback = false): boolean {
  const value = settings[key];
  return typeof value === "boolean" ? value : fallback;
}

export function readText(settings: SettingsMap, key: string): string | null {
  const value = settings[key];
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

/** KDV oranı — girilmemişse yasal varsayılan %20 */
export function taxRate(settings: SettingsMap): number {
  return readNumber(settings, "tax_rate") ?? 20;
}
