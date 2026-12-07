import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import pg from "pg";
import { test as base, expect, type Browser, type Page } from "@playwright/test";

import { E2E } from "./env";

// ------------------------------------------------------------- tarayıcı

/** Çerez bildirimini kapatılmış sayan çerez — bant testleri engellemesin */
const CONSENT = { name: "cerez_tercihi", value: "essential", url: E2E.baseURL };

export const test = base.extend({
  // Playwright'ın "use" parametresi; React kancası sanılmasın diye adı farklı
  context: async ({ context }, provide) => {
    await context.addCookies([CONSENT]);
    await provide(context);
  },
});
export { expect };

export const adminState = path.join(E2E.stateDir, "admin.json");
export const customerState = path.join(E2E.stateDir, "customer.json");

/** Kayıtlı oturumla yeni sekme (yönetici ya da hazır müşteri) */
export async function pageAs(browser: Browser, state: string): Promise<Page> {
  const context = await browser.newContext({ storageState: state, baseURL: E2E.baseURL });
  await context.addCookies([CONSENT]);
  return context.newPage();
}

export async function anonymousPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ baseURL: E2E.baseURL });
  await context.addCookies([CONSENT]);
  return context.newPage();
}

export async function login(page: Page, email: string, password: string) {
  await page.goto("/giris");
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click("button[type=submit]");
  await page.waitForURL("**/hesabim**");
}

/** Bot tuzağı: form 2 saniyeden hızlı gönderilirse reddedilir */
export const humanPause = () => new Promise((resolve) => setTimeout(resolve, 2200));

// ------------------------------------------------------------- veritabanı

let pool: pg.Pool | null = null;

export async function sql<T extends Record<string, unknown> = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  pool ??= new pg.Pool({ connectionString: E2E.databaseUrl, max: 2 });
  const result = await pool.query(text, params);
  return result.rows as T[];
}

export async function orderId(orderNumber: string) {
  const [row] = await sql<{ id: string }>(`SELECT id FROM "Order" WHERE "orderNumber" = $1`, [
    orderNumber,
  ]);
  return row!.id;
}

// ---------------------------------------------------------------- e-posta

export type Mail = {
  to: string;
  subject: string;
  /** Çözülmüş gövde (metin + HTML) */
  body: string;
  attachments: Array<{ filename: string; content: string }>;
};

function decodeWords(value: string) {
  return value.replace(/=\?UTF-8\?([QB])\?([^?]*)\?=\s*/gi, (_, encoding: string, text: string) =>
    encoding.toUpperCase() === "B"
      ? Buffer.from(text, "base64").toString("utf8")
      : decodeQuotedPrintable(text.replace(/_/g, " ")),
  );
}

function decodeQuotedPrintable(text: string) {
  const bytes = text
    .replace(/=\r?\n/g, "")
    .replace(/=([0-9A-F]{2})/gi, (_, hex: string) => `%${hex}`)
    .replace(/%(?![0-9A-F]{2})/gi, "%25");
  try {
    return decodeURIComponent(bytes);
  } catch {
    return text;
  }
}

function parseMail(raw: string): Mail {
  const headerEnd = raw.indexOf("\n\n");
  const headers = raw.slice(0, headerEnd).replace(/\n[ \t]+/g, " ");
  const header = (name: string) =>
    decodeWords(new RegExp(`^${name}: (.*)$`, "mi").exec(headers)?.[1] ?? "");

  const attachments: Mail["attachments"] = [];
  const parts = raw.split(/\n--[^\n]+\n/);
  let body = "";
  for (const part of parts) {
    const split = part.indexOf("\n\n");
    if (split < 0) continue;
    const partHeaders = part.slice(0, split).replace(/\n[ \t]+/g, " ");
    const content = part.slice(split + 2);
    const filename = /filename="?([^";\n]+)"?/i.exec(partHeaders)?.[1];
    const base64 = /content-transfer-encoding: base64/i.test(partHeaders);
    const decoded = base64
      ? Buffer.from(content.replace(/\s+/g, ""), "base64").toString("utf8")
      : /quoted-printable/i.test(partHeaders)
        ? decodeQuotedPrintable(content)
        : content;
    if (filename) attachments.push({ filename, content: decoded });
    else if (/content-type: text\//i.test(partHeaders)) body += decoded + "\n";
  }
  return { to: header("To"), subject: header("Subject"), body, attachments };
}

export function readMails(): Mail[] {
  if (!fs.existsSync(E2E.mailDir)) return [];
  return fs
    .readdirSync(E2E.mailDir)
    .filter((name) => name.endsWith(".eml"))
    .sort()
    .map((name) => parseMail(fs.readFileSync(path.join(E2E.mailDir, name), "utf8")));
}

/** Koşula uyan e-posta gelene kadar bekler (gönderim yanıttan sonra yapılır) */
export async function waitForMail(match: (mail: Mail) => boolean, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const found = readMails().filter(match).at(-1);
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("Beklenen e-posta gelmedi");
}

/** E-postadaki site bağlantısı (ör. /sepet?h=…) */
export function linkIn(mail: Mail, pathPrefix: string) {
  const escaped = `${E2E.baseURL}${pathPrefix}`.replace(/[.?]/g, "\\$&");
  const match = new RegExp(`${escaped}[^\\s"<>]*`).exec(mail.body);
  if (!match) throw new Error(`E-postada ${pathPrefix} bağlantısı yok`);
  return match[0].replace(/&amp;/g, "&");
}

// ---------------------------------------------------------------- dosyalar

/** Yükleme testleri için geçerli bir PNG (tek renk) */
export function makePng(width = 1200, height = 500): Buffer {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buffer: Buffer) => {
    let c = 0xffffffff;
    for (const byte of buffer) c = crcTable[(c ^ byte) & 0xff]! ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const sum = Buffer.alloc(4);
    sum.writeUInt32BE(crc(body));
    return Buffer.concat([length, body, sum]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit derinliği
  header[9] = 2; // RGB
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++) row.set([232, 84, 47], 1 + x * 3);
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
