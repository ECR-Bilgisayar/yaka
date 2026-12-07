import { test } from "node:test";
import assert from "node:assert/strict";

import {
  contractFileName,
  renderContractHtml,
  type ContractData,
} from "./contract-document";
import { termsHash, type Seller } from "./terms-hash";

const seller: Seller = {
  name: "ECR Etkinlik Bilgisayar",
  taxOffice: "Kadıköy",
  taxNumber: "1234567890",
  address: "İstanbul",
  email: "bilgi@example.com",
  phone: null,
};

function data(overrides: Partial<ContractData> = {}): ContractData {
  return {
    orderNumber: "YI-2026-0010",
    orderedAt: new Date("2026-12-07T17:48:00Z"),
    acceptedAt: new Date("2026-12-07T17:48:00Z"),
    version: "2026-12-07T10:00:00.000Z",
    paymentMethod: "BANK_TRANSFER",
    buyer: { name: "Ali <script>", email: "a@b.c", phone: null },
    billing: {
      companyName: "Acme & Co",
      taxOffice: "Moda",
      taxNumber: "1",
      line: "Cad. 1",
    },
    shipping: {
      recipient: "Ali",
      city: "İstanbul",
      district: "Kadıköy",
      line: "Cad. 1",
    },
    items: [
      {
        name: "Tek Kanca Yaka İpi",
        quantity: 1000,
        unitPrice: "17.50",
        setupFee: "0",
        lineTotal: "17500.00",
        options: ["Genişlik: 20 mm"],
      },
    ],
    totals: {
      subtotal: "17500",
      discount: "0",
      shipping: "0",
      taxRate: "20",
      tax: "3500",
      grand: "21000",
    },
    terms: {
      title: "Mesafeli Satış Sözleşmesi",
      content: "MADDE 1\nBirinci.\n\nMADDE 2 <b>",
      seller,
    },
    ...overrides,
  };
}

test("sözleşme belgesi: taraflar, kalemler, tutarlar, metin; kullanıcı girdisi kaçışlı", () => {
  const html = renderContractHtml(data());
  assert.ok(html.startsWith("<!doctype html>"));
  for (const expected of [
    "YI-2026-0010",
    "ECR Etkinlik Bilgisayar",
    "Kadıköy / 1234567890",
    "Tek Kanca Yaka İpi",
    "Genişlik: 20 mm",
    "1.000",
    "21.000,00",
    "Havale / EFT",
    "7 Aralık 2026 20:48", // Türkiye saati
    "<p>MADDE 1\nBirinci.</p>",
  ]) {
    assert.ok(html.includes(expected), expected);
  }
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("Ali &lt;script&gt;"));
  assert.ok(html.includes("Acme &amp; Co"));
  assert.ok(html.includes("MADDE 2 &lt;b&gt;"));
});

test("arşiv öncesi onay: metin yerine açıklama ve sürüm", () => {
  const html = renderContractHtml(data({ terms: null }));
  assert.ok(html.includes("arşivlenmeye başlamasından önce"));
  assert.ok(html.includes("2026-12-07T10:00:00.000Z"));
  assert.equal(contractFileName("YI-1"), "mesafeli-satis-sozlesmesi-YI-1.html");
});

test("arşiv anahtarı: aynı metin + satıcı aynı kayıt, herhangi biri değişince yeni kayıt", () => {
  const base = { title: "S", content: "metin", seller };
  assert.equal(termsHash(base), termsHash({ ...base, seller: { ...seller } }));
  assert.notEqual(termsHash(base), termsHash({ ...base, content: "metin." }));
  assert.notEqual(
    termsHash(base),
    termsHash({ ...base, seller: { ...seller, address: "Ankara" } }),
  );
});
