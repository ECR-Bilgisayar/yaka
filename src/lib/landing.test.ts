import { test } from "node:test";
import assert from "node:assert/strict";

import {
  faqsToText,
  parseBody,
  parseFaqs,
  RESERVED_SLUGS,
  SLUG_PATTERN,
  textToFaqs,
} from "./landing";

test("gövde: paragraf, ara başlık ve madde listesi", () => {
  const blocks = parseBody(
    "## Başlık\n\nBirinci paragraf\nikinci satır\n\n- bir\n- iki\n* üç\n\nSon paragraf",
  );
  assert.deepEqual(blocks, [
    { type: "heading", text: "Başlık" },
    { type: "paragraph", text: "Birinci paragraf\nikinci satır" },
    { type: "list", items: ["bir", "iki", "üç"] },
    { type: "paragraph", text: "Son paragraf" },
  ]);
});

test("gövde: aynı blokta başlık + metin + liste karışık; Windows satır sonları", () => {
  const blocks = parseBody("## A\r\nmetin\r\n- m1\r\nsonra");
  assert.deepEqual(
    blocks.map((block) => block.type),
    ["heading", "paragraph", "list", "paragraph"],
  );
});

test("gövde: HTML metin olarak kalır (ayrıştırıcı işaretleme üretmez)", () => {
  const [block] = parseBody("<script>alert(1)</script>");
  assert.deepEqual(block, {
    type: "paragraph",
    text: "<script>alert(1)</script>",
  });
});

test("SSS: S:/C: metni ↔ liste, çok satırlı cevap", () => {
  const faqs = textToFaqs(
    "S: Soru 1?\nC: Cevap 1\ndevamı\n\ns: Soru 2?\nc: Cevap 2",
  );
  assert.deepEqual(faqs, [
    { question: "Soru 1?", answer: "Cevap 1\ndevamı" },
    { question: "Soru 2?", answer: "Cevap 2" },
  ]);
  assert.deepEqual(textToFaqs(faqsToText(faqs)), faqs);
});

test("SSS: veritabanındaki bozuk satırlar atlanır", () => {
  assert.deepEqual(parseFaqs("metin"), []);
  assert.deepEqual(
    parseFaqs([
      { question: "S", answer: "C" },
      { question: "eksik" },
      null,
      { question: " ", answer: "x" },
    ]),
    [{ question: "S", answer: "C" }],
  );
});

test("adres kuralları: küçük harf-tire; sitenin rotaları ayrılmış", () => {
  assert.ok(SLUG_PATTERN.test("yaka-ipi-fiyatlari"));
  assert.ok(!SLUG_PATTERN.test("Yaka-İpi"));
  assert.ok(!SLUG_PATTERN.test("-bas"));
  assert.ok(!SLUG_PATTERN.test("cift--tire"));
  for (const route of [
    "urun",
    "teklif",
    "yonetim",
    "api",
    "hesabim",
    "e-posta-tercihi",
  ]) {
    assert.ok(RESERVED_SLUGS.includes(route), route);
  }
});
