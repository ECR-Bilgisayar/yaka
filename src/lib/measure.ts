/**
 * Ölçü biçimlendirme.
 *
 * Veritabanında her ölçü milimetre cinsinden saklanır — tek birim, hesapta
 * dönüşüm hatası olmaz. Gösterimde birim ürüne göre değişir:
 *
 *   - Yaka ipi  → boy santimetre ile anlamlı (90 cm), genişlik ayrı seçenek (10–25 mm)
 *   - Kart      → milimetre ile anlamlı (90 × 130 mm)
 */

function trim(value: number) {
  return Number(value.toFixed(2)).toLocaleString("tr-TR");
}

export function formatPrintSize(
  kind: string,
  widthMm: unknown,
  heightMm?: unknown,
): string | null {
  const width = widthMm === null || widthMm === undefined ? null : Number(widthMm);
  const height = heightMm === null || heightMm === undefined ? null : Number(heightMm);

  if (width === null || Number.isNaN(width)) return null;

  if (kind === "LANYARD") {
    // Yaka ipinde tek ölçü var: boy. Santimetre olarak gösterilir.
    return `${trim(width / 10)} cm`;
  }

  if (height !== null && !Number.isNaN(height)) {
    return `${trim(width)} × ${trim(height)} mm`;
  }

  return `${trim(width)} mm`;
}
