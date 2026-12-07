import { E2E } from "./env";
import {
  adminState,
  anonymousPage,
  customerState,
  expect,
  orderId,
  pageAs,
  sql,
  test,
} from "./helpers";

/**
 * Panel ayarlarının sitede karşılığı: KDV dahil gösterim, teklif eşiği,
 * kargo açıklaması, ekspres üretim seçeneği, onay zorunlu değilken doğrudan
 * üretime alma ve tahmini kargo tarihi. Ayarlar testten sonra geri alınır.
 */
test.describe.configure({ mode: "serial" });

async function setSetting(key: string, value: unknown) {
  await sql(`UPDATE "Setting" SET value = $2::jsonb WHERE key = $1`, [key, JSON.stringify(value)]);
}

async function setExpress(active: boolean) {
  await sql(
    `UPDATE "OptionValue" SET "isActive" = $1, "setupFee" = 500
     WHERE code = 'express' AND "optionId" = (SELECT id FROM "Option" WHERE code = 'production_speed')`,
    [active],
  );
}

test.afterAll(async () => {
  await setSetting("prices_include_tax", false);
  await setSetting("quote_threshold_quantity", null);
  await setSetting("shipping_note", null);
  await setSetting("proof_required", true);
  await setSetting("express_production_days", null);
  await setExpress(false);
  await sql(
    `DELETE FROM "CartItem" WHERE "cartId" IN
       (SELECT c.id FROM "Cart" c JOIN "User" u ON u.id = c."userId" WHERE u.email = $1)`,
    [E2E.customer.email],
  );
});

test("KDV dahil gösterim, teklif eşiği ve kargo açıklaması", async ({ browser }) => {
  await setSetting("prices_include_tax", true);
  await setSetting("quote_threshold_quantity", 400);
  await setSetting("shipping_note", "İstanbul içi elden teslim için bize yazın.");

  // Fiyat tablosu: 50 adet kademesi 30 ₺ + %20 KDV = 36 ₺; 400 üstü teklif
  const visitor = await anonymousPage(browser);
  await visitor.goto("/");
  const table = visitor.locator("table", { hasText: "Birim fiyat" }).first();
  await expect(table).toContainText("36,00");
  // 251–500 kademesi eşiğin altından başladığı için fiyatlı; 501 ve üstü teklif
  await expect(table.locator("tr", { hasText: "251" }).first()).not.toContainText("Teklif alın");
  await expect(table.locator("tr", { hasText: "501" }).first()).toContainText("Teklif alın");
  await expect(visitor.locator("text=KDV dahildir").first()).toBeVisible();

  const customer = await pageAs(browser, customerState);
  await customer.goto("/urun/tek-kanca-yaka-ipi");
  await expect(customer.locator("text=Birim fiyat (KDV dahil)")).toBeVisible();
  await customer.getByLabel("Adet", { exact: true }).fill("500");
  await expect(customer.locator("text=size özel fiyat")).toBeVisible();
  await customer.getByLabel("Adet", { exact: true }).fill("100");
  await customer.getByLabel("Adet", { exact: true }).blur();
  await customer.click("button:has-text('Sepete ekle')");
  await customer.waitForURL("**/sepet");
  await expect(customer.locator("text=İstanbul içi elden teslim için bize yazın.")).toBeVisible();
});

test("ekspres üretim: kapalıyken görünmez, açılınca ücretiyle seçilir", async ({ browser }) => {
  const customer = await pageAs(browser, customerState);
  await customer.goto("/urun/tek-kanca-yaka-ipi");
  await expect(customer.locator("h2", { hasText: "Üretim süresi" })).toHaveCount(0);

  await setExpress(true);
  await setSetting("express_production_days", 2);
  await customer.reload();
  await expect(customer.locator("h2", { hasText: "Üretim süresi" })).toBeVisible();
  await expect(customer.locator("button", { hasText: "Standart · 5 iş günü" })).toBeVisible();
  const express = customer.locator("button", { hasText: "Ekspres · 2 iş günü" });
  await expect(express).toContainText("500,00 sabit");
  await express.click();
  await expect(customer.locator("text=Kalıp / kurulum")).toBeVisible();
});

test("onay zorunlu değilse doğrudan üretime alınır; ekspres kargo tarihi yazılır", async ({
  browser,
}) => {
  await setSetting("proof_required", false);
  const customer = await pageAs(browser, customerState);

  // Ekspres seçili sipariş
  await customer.goto("/urun/tek-kanca-yaka-ipi");
  await customer.locator("button", { hasText: "Ekspres" }).click();
  await customer.click("button:has-text('Sepete ekle')");
  await customer.waitForURL("**/sepet");
  await customer.goto("/siparis");
  await customer.locator("input[type=checkbox]").last().check();
  await customer.click("button:has-text('Siparişi ver')");
  await customer.waitForURL(/\/siparis\/YI-/);
  const orderNumber = customer.url().split("/").pop()!;

  const admin = await pageAs(browser, adminState);
  await admin.goto(`/yonetim/siparisler/${await orderId(orderNumber)}`);
  await admin.selectOption("#status", "PAYMENT_RECEIVED");
  await admin.click("button:has-text('Durumu güncelle')");
  await expect(admin.locator("span.badge", { hasText: "Ödeme Alındı" }).first()).toBeVisible();
  await admin.selectOption("#status", "IN_PRODUCTION");
  await admin.click("button:has-text('Durumu güncelle')");
  await expect(admin.locator("span.badge", { hasText: "Üretimde" }).first()).toBeVisible();

  const [order] = await sql<{ days: number }>(
    `SELECT (("promisedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Istanbul')::date - (NOW() AT TIME ZONE 'Europe/Istanbul')::date) AS days
     FROM "Order" WHERE "orderNumber" = $1`,
    [orderNumber],
  );
  // 2 iş günü: hafta sonu araya girerse takvimde 4 güne kadar uzar
  expect(order!.days).toBeGreaterThanOrEqual(2);
  expect(order!.days).toBeLessThanOrEqual(4);

  await customer.goto(`/hesabim/${orderNumber}`);
  await expect(customer.locator("text=Tahmini kargoya veriliş")).toBeVisible();
});
