import { adminState, customerState, expect, pageAs, test } from "./helpers";

/** Yönetim paneli erişimi ve raporlar */

test("müşteri yönetim paneline giremez", async ({ browser }) => {
  const customer = await pageAs(browser, customerState);
  await customer.goto("/yonetim");
  await expect(customer).toHaveURL(/\/$/);
  const csv = await customer.request.get("/yonetim/raporlar/csv", { maxRedirects: 0 });
  expect(csv.status()).not.toBe(200);
});

test("raporlar açılır, CSV iner", async ({ browser }) => {
  const admin = await pageAs(browser, adminState);
  await admin.goto("/yonetim/raporlar?donem=bu-yil");
  await expect(admin.locator("h1", { hasText: "Raporlar" })).toBeVisible();
  for (const heading of ["Ürünler", "Teklif talepleri", "Sepet hatırlatma", "Operasyon"]) {
    await expect(admin.locator("h2", { hasText: heading }).first()).toBeVisible();
  }
  const csv = await admin.request.get("/yonetim/raporlar/csv?donem=bu-yil");
  expect(csv.status()).toBe(200);
  expect(csv.headers()["content-type"]).toContain("text/csv");
  expect(await csv.text()).toContain("Sipariş no;Ödeme tarihi");
});

test("genel bakış ve sipariş listesi açılır", async ({ browser }) => {
  const admin = await pageAs(browser, adminState);
  await admin.goto("/yonetim");
  await expect(admin.locator("h1", { hasText: "Genel Bakış" })).toBeVisible();
  await admin.goto("/yonetim/siparisler");
  await expect(admin.locator("text=YI-").first()).toBeVisible();
});
