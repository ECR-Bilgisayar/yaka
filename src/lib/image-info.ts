/**
 * Yüklenen tasarımın piksel ölçüsünü ve DPI bilgisini dosya başlığından okur.
 *
 * Harici bir görüntü kütüphanesi eklemiyoruz: baskı dosyalarının çoğu PDF/AI
 * geliyor ve onların zaten piksel ölçüsü yok. PNG ve JPEG için başlık okumak
 * çözünürlük uyarısı vermeye yetiyor; diğer tiplerde ölçü bilinmiyor olarak
 * işaretlenip müşteriye "kontrol edeceğiz" denir.
 */

export type ImageInfo = {
  widthPx: number;
  heightPx: number;
  /** Dosyada gömülü çözünürlük; yoksa null */
  dpi: number | null;
};

function parsePng(buffer: Buffer): ImageInfo | null {
  // PNG imzası + IHDR
  if (buffer.length < 24) return null;
  if (buffer.readUInt32BE(0) !== 0x89504e47) return null;

  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);

  // pHYs bloğu piksel/metre cinsinden çözünürlük taşır
  let dpi: number | null = null;
  let offset = 8;
  while (offset + 8 < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString("ascii", offset + 4, offset + 8);
    if (type === "pHYs" && offset + 8 + 9 <= buffer.length) {
      const pixelsPerUnitX = buffer.readUInt32BE(offset + 8);
      const unit = buffer.readUInt8(offset + 16);
      if (unit === 1 && pixelsPerUnitX > 0) {
        dpi = Math.round(pixelsPerUnitX * 0.0254);
      }
      break;
    }
    if (type === "IDAT" || length < 0) break;
    offset += 12 + length;
  }

  return { widthPx: width, heightPx: height, dpi };
}

function parseJpeg(buffer: Buffer): ImageInfo | null {
  if (buffer.length < 4) return null;
  if (buffer.readUInt16BE(0) !== 0xffd8) return null;

  let dpi: number | null = null;
  let offset = 2;

  while (offset + 4 < buffer.length) {
    if (buffer.readUInt8(offset) !== 0xff) {
      offset++;
      continue;
    }

    const marker = buffer.readUInt8(offset + 1);
    const length = buffer.readUInt16BE(offset + 2);

    // APP0 (JFIF) çözünürlük taşır
    if (marker === 0xe0 && offset + 14 < buffer.length) {
      const units = buffer.readUInt8(offset + 11);
      const densityX = buffer.readUInt16BE(offset + 12);
      if (densityX > 0) {
        if (units === 1) dpi = densityX; // piksel/inç
        else if (units === 2) dpi = Math.round(densityX * 2.54); // piksel/cm
      }
    }

    // SOF blokları gerçek ölçüyü taşır
    const isStartOfFrame =
      marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;

    if (isStartOfFrame && offset + 9 < buffer.length) {
      return {
        heightPx: buffer.readUInt16BE(offset + 5),
        widthPx: buffer.readUInt16BE(offset + 7),
        dpi,
      };
    }

    offset += 2 + length;
  }

  return null;
}

export function readImageInfo(buffer: Buffer, mimeType: string): ImageInfo | null {
  try {
    if (mimeType === "image/png") return parsePng(buffer);
    if (mimeType === "image/jpeg") return parseJpeg(buffer);
    return null;
  } catch {
    return null;
  }
}

/** Baskı için kabul edilebilir en düşük çözünürlük */
export const MIN_PRINT_DPI = 150;

/** Tarayıcıda doğrudan gösterilebilen tipler — canlı önizleme bunlarda çalışır */
export function isPreviewable(mimeType: string) {
  return ["image/png", "image/jpeg", "image/webp", "image/svg+xml"].includes(mimeType);
}
