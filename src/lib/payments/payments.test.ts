import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

import { mokaCheckKey, mokaProvider } from "./moka";
import { testCallbackFields, testProvider } from "./test-provider";

test("Moka CheckKey: sha256(DealerCode + MK + Username + PD + Password), küçük harf hex", () => {
  const key = mokaCheckKey("1730", "TestMoka2", "HYSYHDS8DU8HU");
  assert.equal(key, createHash("sha256").update("1730MKTestMoka2PDHYSYHDS8DU8HU").digest("hex"));
  assert.match(key, /^[0-9a-f]{64}$/);
});

test("Moka: entegrasyon tamamlanana kadar bilgiler girilse de kapalı", () => {
  const saved = { ...process.env };
  Object.assign(process.env, { MOKA_DEALER_CODE: "1", MOKA_USERNAME: "u", MOKA_PASSWORD: "p" });
  try {
    assert.equal(mokaProvider.isReady(), false);
  } finally {
    process.env = saved;
  }
});

test("test sağlayıcı: imzalı dönüş kabul, değiştirilmiş dönüş reddedilir", async () => {
  const fields = testCallbackFields("pay_1", "paid", 175380);
  const ok = await testProvider.verifyCallback(new URLSearchParams(fields));
  assert.deepEqual(
    { outcome: ok.outcome, paymentId: ok.paymentId, paidAmount: ok.paidAmount },
    { outcome: "paid", paymentId: "pay_1", paidAmount: 175380 },
  );

  for (const tampered of [
    { ...fields, amount: "1" },
    { ...fields, paymentId: "pay_2" },
    { ...fields, outcome: "failed" },
    { ...fields, signature: "x" },
  ]) {
    await assert.rejects(testProvider.verifyCallback(new URLSearchParams(tampered)));
  }

  const failed = await testProvider.verifyCallback(
    new URLSearchParams(testCallbackFields("pay_1", "failed", 175380)),
  );
  assert.equal(failed.outcome, "failed");
});

test("test sağlayıcı üretimde çalışmaz", () => {
  const env = process.env as Record<string, string | undefined>;
  const saved = env.NODE_ENV;
  env.NODE_ENV = "production";
  try {
    assert.equal(testProvider.isReady(), false);
  } finally {
    env.NODE_ENV = saved;
  }
});
