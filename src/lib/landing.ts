/**
 * Açılış sayfaları için yardımcılar: adres kuralları, gövde metninin
 * bloklara ayrılması ve sayfaya özel SSS'nin okunması.
 *
 * Gövde panelde düz metin olarak yazılır; HTML kabul edilmez:
 *   boş satır            → yeni paragraf
 *   "## Başlık"          → ara başlık (H2)
 *   "- madde"            → madde işaretli liste
 *   "**kalın**"          → kalın yazı
 *   "[metin](/adres)"    → bağlantı (site içi, https, e-posta, telefon)
 *   "![açıklama](adres)" → tek satırda görsel
 *   "[[blok]]"           → tek satırda canlı bölüm (bilgi sayfalarında; bkz.
 *                          components/page-blocks.tsx)
 */

/** Sitenin kendi rotaları — açılış sayfası bu adresleri alamaz */
export const RESERVED_SLUGS = [
  "urun",
  "teklif",
  "sepet",
  "siparis",
  "hesabim",
  "giris",
  "kayit",
  "sifremi-unuttum",
  "sifre-yenile",
  "e-posta-tercihi",
  "hesap-kapatildi",
  "odeme",
  "yonetim",
  "api",
  "sitemap.xml",
  "robots.txt",
];

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export type BodyBlock =
  | { type: "heading"; text: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; items: string[] }
  | { type: "image"; alt: string; src: string }
  | { type: "block"; name: string };

const IMAGE_LINE = /^!\[([^\]]*)\]\(([^)\s]+)\)$/;
const BLOCK_LINE = /^\[\[([a-z0-9-]+)\]\]$/;

/** Bağlantı ve görsel adresleri: site içi, https, e-posta, telefon — javascript: vb. değil */
export function isSafeHref(href: string, options: { image?: boolean } = {}) {
  if (href.startsWith("/") && !href.startsWith("//")) return true;
  if (/^https:\/\/[^\s]+$/i.test(href)) return true;
  if (options.image) return false;
  return /^(mailto:[^\s]+@[^\s]+|tel:\+?[\d\s-]+)$/i.test(href);
}

export type InlineSegment =
  | { type: "text"; text: string }
  | { type: "bold"; text: string }
  | { type: "link"; text: string; href: string };

/** Satır içi biçim: **kalın** ve [metin](adres). Güvenli olmayan adres düz metin kalır. */
export function parseInline(text: string): InlineSegment[] {
  const segments: InlineSegment[] = [];
  const pattern = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > last) segments.push({ type: "text", text: text.slice(last, index) });
    if (match[1] !== undefined) {
      segments.push({ type: "bold", text: match[1] });
    } else if (isSafeHref(match[3]!)) {
      segments.push({ type: "link", text: match[2]!, href: match[3]! });
    } else {
      segments.push({ type: "text", text: match[0] });
    }
    last = index + match[0].length;
  }
  if (last < text.length) segments.push({ type: "text", text: text.slice(last) });
  return segments;
}

export function parseBody(body: string): BodyBlock[] {
  const blocks: BodyBlock[] = [];

  for (const chunk of body.replace(/\r\n/g, "\n").split(/\n\s*\n/)) {
    const lines = chunk
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    let paragraph: string[] = [];
    let list: string[] = [];
    const flushParagraph = () => {
      if (paragraph.length) blocks.push({ type: "paragraph", text: paragraph.join("\n") });
      paragraph = [];
    };
    const flushList = () => {
      if (list.length) blocks.push({ type: "list", items: list });
      list = [];
    };

    for (const line of lines) {
      const image = IMAGE_LINE.exec(line);
      const block = BLOCK_LINE.exec(line);
      if (image && isSafeHref(image[2]!, { image: true })) {
        flushParagraph();
        flushList();
        blocks.push({ type: "image", alt: image[1]!.trim(), src: image[2]! });
      } else if (block) {
        flushParagraph();
        flushList();
        blocks.push({ type: "block", name: block[1]! });
      } else if (line.startsWith("## ")) {
        flushParagraph();
        flushList();
        blocks.push({ type: "heading", text: line.slice(3).trim() });
      } else if (/^[-•*] /.test(line)) {
        flushParagraph();
        list.push(line.slice(2).trim());
      } else {
        flushList();
        paragraph.push(line);
      }
    }
    flushParagraph();
    flushList();
  }

  return blocks;
}

export type LandingFaq = { question: string; answer: string };

/** Veritabanındaki JSON'u güvenle okur; bozuk satırları atlar */
export function parseFaqs(value: unknown): LandingFaq[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (row): row is LandingFaq =>
        typeof row === "object" &&
        row !== null &&
        typeof (row as LandingFaq).question === "string" &&
        typeof (row as LandingFaq).answer === "string",
    )
    .map((row) => ({ question: row.question.trim(), answer: row.answer.trim() }))
    .filter((row) => row.question && row.answer);
}

/**
 * Paneldeki SSS kutusu: her soru "S: …" ile başlar, cevabı "C: …" satırları.
 * Düz metin düzenlemesi JSON yazmaktan kolay.
 */
export function faqsToText(faqs: LandingFaq[]): string {
  return faqs.map((faq) => `S: ${faq.question}\nC: ${faq.answer}`).join("\n\n");
}

export function textToFaqs(text: string): LandingFaq[] {
  const faqs: LandingFaq[] = [];
  let current: LandingFaq | null = null;

  for (const raw of text.replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.trim();
    if (/^S:\s*/i.test(line)) {
      if (current) faqs.push(current);
      current = { question: line.replace(/^S:\s*/i, ""), answer: "" };
    } else if (/^C:\s*/i.test(line) && current) {
      current.answer = [current.answer, line.replace(/^C:\s*/i, "")].filter(Boolean).join("\n");
    } else if (line && current) {
      current.answer = [current.answer, line].filter(Boolean).join("\n");
    }
  }
  if (current) faqs.push(current);

  return faqs.map((faq) => ({ question: faq.question.trim(), answer: faq.answer.trim() }));
}
