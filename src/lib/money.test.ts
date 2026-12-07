import { test } from "node:test";
import assert from "node:assert/strict";

import { applyDiscount, formatKurus, toKurus, toLira } from "./money";

test("toKurus: sayı, metin (Prisma Decimal) ve boş değerler", () => {
  assert.equal(toKurus(28.5), 2850);
  assert.equal(toKurus("28.50"), 2850);
  assert.equal(toKurus({ toString: () => "1234.56" }), 123456);
  assert.equal(toKurus(null), 0);
  assert.equal(toKurus(undefined), 0);
  assert.equal(toKurus("abc"), 0);
});

test("toKurus: kayan nokta hatası kuruşa yuvarlanır", () => {
  // 0.1 + 0.2 = 0.30000000000000004
  assert.equal(toKurus(0.1 + 0.2), 30);
  // 1.005 * 100 = 100.49999999999999 → JS'de 100'e yuvarlanır; belgelenen davranış
  assert.equal(toKurus(1.005), 100);
});

test("toLira: kuruştan TL'ye", () => {
  assert.equal(toLira(171000), 1710);
  assert.equal(toLira(1), 0.01);
  assert.equal(toLira(290880), 2908.8);
});

test("applyDiscount: yüzde indirim kuruş üzerinde, yuvarlamalı", () => {
  assert.equal(applyDiscount(10000, 0), 10000);
  assert.equal(applyDiscount(10000, 10), 9000);
  assert.equal(applyDiscount(999, 15), 849); // 849.15 → 849
});

test("formatKurus: Türkçe para biçimi", () => {
  // Intl, ₺ ile tutar arasına bölünmez boşluk koyabilir; rakam kısmı kesin
  assert.match(formatKurus(171000), /1\.710,00/);
  assert.match(formatKurus(5), /0,05/);
});
