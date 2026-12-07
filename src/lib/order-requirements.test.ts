import { test } from "node:test";
import assert from "node:assert/strict";

import {
  awaitsCustomerConfirmation,
  hasCorporateBilling,
  isValidTaxNumber,
  requiresBillingInfo,
  requiresTermsAcceptance,
} from "./order-requirements";

const billing = {
  companyName: "Örnek A.Ş.",
  taxOffice: "Kadıköy",
  taxNumber: "1234567890",
  isEInvoice: false,
  recipient: "Ayşe",
  phone: "05551112233",
  city: "İstanbul",
  district: "Kadıköy",
  line: "Moda Cad. No:1",
};

const order = (
  overrides: Partial<Parameters<typeof requiresBillingInfo>[0]> = {},
) => ({
  status: "AWAITING_PAYMENT",
  termsAcceptedAt: null as Date | null,
  billingSnapshot: null as unknown,
  user: { accountType: "INDIVIDUAL" },
  quote: { id: "q1" } as { id: string } | null,
  ...overrides,
});

test("sözleşme onayı: onaylanmamış ve iptal olmayan siparişte istenir", () => {
  assert.equal(requiresTermsAcceptance(order()), true);
  assert.equal(
    requiresTermsAcceptance(order({ termsAcceptedAt: new Date() })),
    false,
  );
  assert.equal(requiresTermsAcceptance(order({ status: "CANCELLED" })), false);
});

test("sözleşme onayı kurumsal hesapta da istenir (muafiyet yok)", () => {
  assert.equal(
    requiresTermsAcceptance(order({ user: { accountType: "CORPORATE" } })),
    true,
  );
});

test("fatura bilgisi: yalnızca kurumsal + tekliften açılan + eksikse", () => {
  const corporate = { user: { accountType: "CORPORATE" } };
  assert.equal(requiresBillingInfo(order(corporate)), true);
  assert.equal(
    requiresBillingInfo(order({ ...corporate, billingSnapshot: billing })),
    false,
  );
  // bireysel
  assert.equal(requiresBillingInfo(order()), false);
  // sitedeki sipariş (teklif değil): kurumsal bilgi kayıtta/ödemede alınmış
  assert.equal(
    requiresBillingInfo(order({ ...corporate, quote: null })),
    false,
  );
  // iptal
  assert.equal(
    requiresBillingInfo(order({ ...corporate, status: "CANCELLED" })),
    false,
  );
});

test("yönetici adres girmiş ama vergi bilgisi yoksa fatura bilgisi hâlâ eksik sayılır", () => {
  const addressOnly = {
    title: "Örnek A.Ş.",
    recipient: "Ayşe",
    phone: "0555",
    city: "İzmir",
    district: "Bornova",
    line: "Sok. 1",
  };
  assert.equal(hasCorporateBilling(addressOnly), false);
  assert.equal(hasCorporateBilling({ ...billing, taxNumber: "  " }), false);
  assert.equal(hasCorporateBilling(billing), true);
  assert.equal(hasCorporateBilling(null), false);
  assert.equal(hasCorporateBilling("metin"), false);
});

test("onay adımı: sözleşme ya da fatura eksikse ödeme/baskı onayı kapalı", () => {
  const corporate = { user: { accountType: "CORPORATE" } };
  assert.equal(
    awaitsCustomerConfirmation(
      order({ ...corporate, termsAcceptedAt: new Date() }),
    ),
    true,
  );
  assert.equal(
    awaitsCustomerConfirmation(
      order({ ...corporate, billingSnapshot: billing }),
    ),
    true,
  );
  assert.equal(
    awaitsCustomerConfirmation(
      order({
        ...corporate,
        billingSnapshot: billing,
        termsAcceptedAt: new Date(),
      }),
    ),
    false,
  );
});

test("vergi numarası: 10 hane VKN ya da 11 hane TCKN, boşluklara tolerans", () => {
  assert.equal(isValidTaxNumber("1234567890"), true);
  assert.equal(isValidTaxNumber("12345678901"), true);
  assert.equal(isValidTaxNumber("123 456 7890"), true);
  assert.equal(isValidTaxNumber("123456789"), false);
  assert.equal(isValidTaxNumber("123456789012"), false);
  assert.equal(isValidTaxNumber("12345abcde"), false);
});
