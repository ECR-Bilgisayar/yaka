/**
 * Dosya kısıtları — istemci tarafında da gerekiyor.
 *
 * storage.ts node:fs ve AWS SDK kullandığı için bir istemci bileşeninden
 * import edilemez; ortak sabitler bu ayrı modülde tutulur.
 */

/** Baskıya uygun dosya tipleri */
export const ACCEPTED_DESIGN_TYPES = [
  "application/pdf",
  "application/postscript", // .ai, .eps
  "application/illustrator",
  "image/vnd.adobe.photoshop",
  "image/png",
  "image/jpeg",
  "image/tiff",
  "image/svg+xml",
] as const;

export const ACCEPTED_IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
] as const;

/** Fatura dosyaları — DIA'dan PDF (e-Arşiv/e-Fatura XML'i de kabul edilir) */
export const ACCEPTED_INVOICE_TYPES = [
  "application/pdf",
  "application/xml",
  "text/xml",
  "image/png",
  "image/jpeg",
] as const;
export const INVOICE_ACCEPT_ATTR = ".pdf,.xml,.png,.jpg,.jpeg";
export const MAX_INVOICE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const MAX_DESIGN_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB
export const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

/** Dosya seçicide gösterilecek uzantı listesi */
export const DESIGN_ACCEPT_ATTR = ".pdf,.ai,.eps,.psd,.png,.jpg,.jpeg,.tif,.tiff,.svg";

/** Tarayıcıda doğrudan gösterilebilen tipler — canlı önizleme bunlarda çalışır */
export const PREVIEWABLE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
] as const;

export function isPreviewableType(mimeType: string) {
  return (PREVIEWABLE_TYPES as readonly string[]).includes(mimeType);
}
