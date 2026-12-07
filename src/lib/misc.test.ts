import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";

import { sanitizeIds } from "./analytics";
import { isLikelyBot } from "./bot-trap";
import { readImageInfo } from "./image-info";
import { formatPrintSize } from "./measure";

// ---------------------------------------------------------------- analitik

test("analitik kimlikleri: geçerli biçim kabul, zararlı değer reddedilir", () => {
  assert.deepEqual(sanitizeIds(" g-abcd1234 ", "AW-123456789"), {
    ga: "G-ABCD1234",
    ads: "AW-123456789",
  });
  assert.deepEqual(sanitizeIds("G-X');alert(1)//", "AW-1');x"), {
    ga: null,
    ads: null,
  });
  assert.deepEqual(sanitizeIds("UA-1234-1", null), { ga: null, ads: null });
});

// ---------------------------------------------------------------- bot tuzağı

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};

test("bot tuzağı: gizli alan dolu ya da 2 sn'den hızlı gönderim", () => {
  assert.equal(isLikelyBot(form({ website: "http://spam" })), true);
  assert.equal(
    isLikelyBot(form({ website: "", _t: String(Date.now() - 500) })),
    true,
  );
  assert.equal(
    isLikelyBot(form({ website: "", _t: String(Date.now() - 5000) })),
    false,
  );
  // damga yok / bozuk: yalnızca gizli alana bakılır
  assert.equal(isLikelyBot(form({ website: "" })), false);
  assert.equal(isLikelyBot(form({ _t: "abc" })), false);
});

// ---------------------------------------------------------------- görsel ölçü

function png(width: number, height: number, dpi?: number) {
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    return Buffer.concat([length, Buffer.from(type), data, Buffer.alloc(4)]); // CRC denetlenmiyor
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const parts = [
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
  ];
  if (dpi) {
    const phys = Buffer.alloc(9);
    const ppm = Math.round(dpi / 0.0254);
    phys.writeUInt32BE(ppm, 0);
    phys.writeUInt32BE(ppm, 4);
    phys[8] = 1;
    parts.push(chunk("pHYs", phys));
  }
  parts.push(
    chunk("IDAT", deflateSync(Buffer.alloc(10))),
    chunk("IEND", Buffer.alloc(0)),
  );
  return Buffer.concat(parts);
}

function jpeg(width: number, height: number, dpi: number) {
  const app0 = Buffer.from([
    0xff,
    0xe0,
    0x00,
    0x10,
    0x4a,
    0x46,
    0x49,
    0x46,
    0x00,
    0x01,
    0x01,
    0x01,
    dpi >> 8,
    dpi & 0xff,
    dpi >> 8,
    dpi & 0xff,
    0x00,
    0x00,
  ]);
  const sof = Buffer.from([
    0xff,
    0xc0,
    0x00,
    0x11,
    0x08,
    height >> 8,
    height & 0xff,
    width >> 8,
    width & 0xff,
    0x03,
    1,
    0x22,
    0,
    2,
    0x11,
    1,
    3,
    0x11,
    1,
  ]);
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    app0,
    sof,
    Buffer.from([0xff, 0xd9]),
  ]);
}

test("PNG: ölçü ve pHYs'ten DPI", () => {
  assert.deepEqual(readImageInfo(png(1063, 236, 300), "image/png"), {
    widthPx: 1063,
    heightPx: 236,
    dpi: 300,
  });
  assert.deepEqual(readImageInfo(png(800, 600), "image/png"), {
    widthPx: 800,
    heightPx: 600,
    dpi: null,
  });
});

test("JPEG: SOF'tan ölçü, JFIF'ten DPI", () => {
  const info = readImageInfo(jpeg(2480, 3508, 300), "image/jpeg");
  assert.equal(info?.widthPx, 2480);
  assert.equal(info?.heightPx, 3508);
  assert.equal(info?.dpi, 300);
});

test("bozuk ya da desteklenmeyen dosya hata fırlatmaz, null döner", () => {
  assert.equal(readImageInfo(Buffer.from("çöp"), "image/png"), null);
  assert.equal(readImageInfo(Buffer.alloc(0), "image/jpeg"), null);
  assert.equal(readImageInfo(png(10, 10), "application/pdf"), null);
  // dosyanın yalnızca başı okunmuş (doğrudan yüklemede ilk 256 KB) — ölçü yine çıkar
  assert.equal(
    readImageInfo(png(500, 40, 150).subarray(0, 60), "image/png")?.widthPx,
    500,
  );
});

// ---------------------------------------------------------------- ölçü

test("ölçü biçimi: yaka ipi cm, kart mm", () => {
  assert.equal(formatPrintSize("LANYARD", 900), "90 cm");
  assert.equal(formatPrintSize("LANYARD", "920.00"), "92 cm");
  assert.equal(formatPrintSize("CARD", 90, 130), "90 × 130 mm");
  assert.equal(formatPrintSize("CARD", 85.6), "85,6 mm");
  assert.equal(formatPrintSize("CARD", null, 130), null);
});
