import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { blocksIn, fillPageVariables, isPageBlock } from "./page-blocks";
import { isSafeHref, parseBody, parseInline } from "./landing";

const values = {
  productionDays: 5,
  expressDays: null,
  proofExpiryDays: 7,
  minOrderQuantity: 50,
  taxRate: 20,
  companyName: "ECR Etkinlik Bilgisayar",
};

test("değişkenler: ayar değeri, ayar yoksa genel ifade, bilinmeyen silinir", () => {
  assert.equal(
    fillPageVariables(
      "Üretim {{uretim_suresi}}, ekspres {{ ekspres_suresi }}, {{bilinmeyen}}son.",
      values,
    ),
    "Üretim 5 iş günü, ekspres daha kısa sürede, son.",
  );
  assert.equal(fillPageVariables("{{min_adet}} adet, KDV {{kdv}}", values), "50 adet, KDV %20");
});

test("bloklar: yalnızca tek satırdaki tanınan bloklar", () => {
  assert.deepEqual(
    blocksIn("[[olculer]]\nmetin [[sss]] içinde\n  [[sss]]  \n[[yok]]\n[[olculer]]"),
    ["olculer", "sss"],
  );
  assert.equal(isPageBlock("kargo"), true);
  assert.equal(isPageBlock("script"), false);
});

test("satır içi biçim ve güvenli bağlantılar", () => {
  assert.deepEqual(parseInline("**kalın** ve [rehber](/tasarim-rehberi)"), [
    { type: "bold", text: "kalın" },
    { type: "text", text: " ve " },
    { type: "link", text: "rehber", href: "/tasarim-rehberi" },
  ]);
  for (const bad of ["javascript:alert(1)", "//evil.com", "http://düz", "data:text/html,x"]) {
    assert.equal(isSafeHref(bad), false, bad);
  }
  for (const good of ["/teklif", "https://wa.me/905", "mailto:a@b.co", "tel:+905551112233"]) {
    assert.equal(isSafeHref(good), true, good);
  }
  // Görselde e-posta / telefon olmaz
  assert.equal(isSafeHref("mailto:a@b.co", { image: true }), false);
  const blocks = parseBody("![Logo](/api/dosya/x.png)\n![x](javascript:alert(1))");
  assert.equal(blocks[0]!.type, "image");
  assert.equal(blocks[1]!.type, "paragraph");
});

test("hazır sayfa metinleri: bloklar tanınıyor, bağlantılar güvenli, değişkenler biliniyor", () => {
  const data = JSON.parse(readFileSync("prisma/site-pages.json", "utf8")) as {
    pages: Array<{ slug: string; content: string; description: string }>;
  };
  assert.equal(data.pages.length, 6);
  for (const page of data.pages) {
    const filled = fillPageVariables(page.content, values);
    assert.ok(!filled.includes("{{"), `${page.slug}: kalan değişken`);
    const names = [...page.content.matchAll(/^\[\[([a-z0-9-]+)\]\]$/gm)].map((m) => m[1]!);
    assert.deepEqual(blocksIn(page.content), [...new Set(names)], `${page.slug}: bilinmeyen blok`);
    for (const [, href] of page.content.matchAll(/\]\(([^)]+)\)/g)) {
      assert.ok(isSafeHref(href!), `${page.slug}: ${href}`);
    }
    assert.ok(page.description.length <= 300, `${page.slug}: açıklama uzun`);
  }
});
