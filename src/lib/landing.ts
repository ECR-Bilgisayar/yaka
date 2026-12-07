/**
 * Açılış sayfaları için yardımcılar: adres kuralları, gövde metninin
 * bloklara ayrılması ve sayfaya özel SSS'nin okunması.
 *
 * Gövde panelde düz metin olarak yazılır; HTML kabul edilmez:
 *   boş satır     → yeni paragraf
 *   "## Başlık"   → ara başlık (H2)
 *   "- madde"     → madde işaretli liste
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
  "yonetim",
  "api",
  "sitemap.xml",
  "robots.txt",
];

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export type BodyBlock =
  | { type: "heading"; text: string }
  | { type: "paragraph"; text: string }
  | { type: "list"; items: string[] };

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
      if (line.startsWith("## ")) {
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
