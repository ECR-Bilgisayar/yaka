import { createHmac } from "node:crypto";

import { E2E } from "./env";
import { customerState, expect, pageAs, sql, test, waitForMail } from "./helpers";
import type { Page } from "@playwright/test";

/**
 * Kartla ödeme (test sağlayıcısıyla): başarısız deneme, başarılı ödeme,
 * tekrar gelen dönüş, sahte dönüş ve tutar uyuşmazlığı.
 */
test.describe.configure({ mode: "serial" });

/** Test sağlayıcısının imzası — sunucuyla aynı gizli anahtarla */
function signed(paymentId: string, outcome: string, amount: number) {
  const signature = createHmac("sha256", E2E.authSecret)
    .update(`test-odeme|${paymentId}|${outcome}|${amount}`)
    .digest("base64url");
  return { paymentId, outcome, amount: String(amount), signature };
}

async function placeOrder(customer: Page) {
  await customer.goto("/urun/tek-kanca-yaka-ipi");
  await customer.click("button:has-text('Sepete ekle')");
  await customer.waitForURL("**/sepet");
  await customer.goto("/siparis");
  await customer.locator("input[type=checkbox]").last().check();
  await customer.click("button:has-text('Siparişi ver')");
  await customer.waitForURL(/\/siparis\/YI-/);
  return customer.url().split("/").pop()!;
}

async function latestPayment(orderNumber: string) {
  const [row] = await sql<{ id: string; status: string; amount: string }>(
    `SELECT p.id, p.status, p.amount FROM "Payment" p JOIN "Order" o ON o.id = p."orderId"
     WHERE o."orderNumber" = $1 ORDER BY p."createdAt" DESC LIMIT 1`,
    [orderNumber],
  );
  return row!;
}

let orderNumber = "";

test("reddedilen kart ödemesi siparişi değiştirmez", async ({ browser }) => {
  const customer = await pageAs(browser, customerState);
  orderNumber = await placeOrder(customer);
  await customer.goto(`/hesabim/${orderNumber}`);
  await customer.click("button:has-text('Kartla öde')");
  await customer.waitForURL("**/odeme/test?**");
  await customer.click("text=Reddet");
  await customer.waitForURL(`**/hesabim/${orderNumber}?odeme=basarisiz**`);
  await expect(customer.locator("text=Ödeme tamamlanamadı")).toBeVisible();
  await expect(
    customer.locator("span.badge", { hasText: "Ödeme Bekleniyor" }).first(),
  ).toBeVisible();
  expect((await latestPayment(orderNumber)).status).toBe("FAILED");
});

test("başarılı kart ödemesi: sipariş ödeme alındıya geçer, e-posta gider", async ({ browser }) => {
  const customer = await pageAs(browser, customerState);
  await customer.goto(`/hesabim/${orderNumber}`);
  await customer.click("button:has-text('Kartla öde')");
  await customer.waitForURL("**/odeme/test?**");
  await customer.click("text=Ödemeyi onayla");
  await customer.waitForURL(`**/hesabim/${orderNumber}?odeme=basarili**`);
  await expect(customer.locator("text=Ödemeniz alındı").first()).toBeVisible();
  await expect(customer.locator("span.badge", { hasText: "Ödeme Alındı" }).first()).toBeVisible();

  const [order] = await sql<{ paymentMethod: string; paymentStatus: string; paid: boolean }>(
    `SELECT "paymentMethod", "paymentStatus", "paidAt" IS NOT NULL AS paid FROM "Order" WHERE "orderNumber" = $1`,
    [orderNumber],
  );
  expect(order).toEqual({ paymentMethod: "MOKA", paymentStatus: "PAID", paid: true });
  await waitForMail(
    (m) => m.to.includes(E2E.customer.email) && m.body.includes("Kartla ödemeniz alındı"),
  );
  await waitForMail(
    (m) => m.to.includes(E2E.adminNotify) && m.subject.includes("Kartla ödeme alındı"),
  );

  // Aynı dönüş tekrar gelirse sipariş ikinci kez geçmez
  const payment = await latestPayment(orderNumber);
  const amount = Math.round(Number(payment.amount) * 100);
  const replay = await customer.request.post("/api/odeme/test", {
    form: signed(payment.id, "paid", amount),
    maxRedirects: 0,
  });
  expect(replay.headers()["location"]).toContain("odeme=basarili");
  const events = await sql(
    `SELECT 1 FROM "OrderEvent" e JOIN "Order" o ON o.id = e."orderId"
     WHERE o."orderNumber" = $1 AND e.status = 'PAYMENT_RECEIVED'`,
    [orderNumber],
  );
  expect(events).toHaveLength(1);
});

test("imzası tutmayan dönüş reddedilir", async ({ request }) => {
  const payment = await latestPayment(orderNumber);
  const forged = { ...signed(payment.id, "paid", 1), amount: "999" };
  const response = await request.post("/api/odeme/test", { form: forged, maxRedirects: 0 });
  expect(response.headers()["location"]).toContain("/hesabim?odeme=hata");
});

test("tutar uyuşmazsa sipariş geçmez, yöneticiye uyarı gider", async ({ browser, request }) => {
  const customer = await pageAs(browser, customerState);
  const second = await placeOrder(customer);
  await customer.goto(`/hesabim/${second}`);
  await customer.click("button:has-text('Kartla öde')");
  await customer.waitForURL("**/odeme/test?**");

  const payment = await latestPayment(second);
  const response = await request.post("/api/odeme/test", {
    form: signed(payment.id, "paid", 100),
    maxRedirects: 0,
  });
  expect(response.headers()["location"]).toContain("odeme=inceleme");
  const [order] = await sql<{ status: string }>(
    `SELECT status FROM "Order" WHERE "orderNumber" = $1`,
    [second],
  );
  expect(order!.status).toBe("AWAITING_PAYMENT");

  // Para alındığı için ikinci ödeme yolu açılmaz
  await customer.goto(`/hesabim/${second}`);
  await expect(customer.locator("text=kontrol edip kısa süre içinde onaylayacağız")).toBeVisible();
  await expect(customer.locator("button:has-text('Kartla öde')")).toHaveCount(0);
  await waitForMail(
    (m) => m.to.includes(E2E.adminNotify) && m.subject.includes("kontrol gerektiriyor"),
  );
});
