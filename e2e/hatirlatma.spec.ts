import { E2E } from "./env";
import { customerState, expect, linkIn, pageAs, sql, test, waitForMail } from "./helpers";

/**
 * Terk edilen sepet hatırlatması: günlük görev e-posta gönderir, müşteri
 * bağlantıyla döner, verdiği sipariş hatırlatmaya yazılır (Raporlar).
 */
test("sepet hatırlatması gider, dönüş ve sipariş kaydedilir", async ({ browser, request }) => {
  const customer = await pageAs(browser, customerState);
  await customer.goto("/urun/cift-kanca-yaka-ipi");
  await customer.click("button:has-text('Sepete ekle')");
  await customer.waitForURL("**/sepet");

  // Sepete 5 saat önce dokunulmuş gibi
  await sql(
    `UPDATE "CartItem" SET "createdAt" = NOW() - interval '5 hours', "updatedAt" = NOW() - interval '5 hours'
     WHERE "cartId" = (SELECT c.id FROM "Cart" c JOIN "User" u ON u.id = c."userId" WHERE u.email = $1)`,
    [E2E.customer.email],
  );

  // Önceki senaryoların siparişleri "sepetten sonra sipariş verdi" sayılmasın
  await sql(
    `UPDATE "Order" SET "createdAt" = NOW() - interval '1 day'
     WHERE "userId" = (SELECT id FROM "User" WHERE email = $1)`,
    [E2E.customer.email],
  );

  const unauthorized = await request.get("/api/cron/gunluk");
  expect(unauthorized.status()).toBe(401);
  const run = await request.get("/api/cron/gunluk", {
    headers: { authorization: `Bearer ${E2E.cronSecret}` },
  });
  expect((await run.json()).sepetHatirlatma).toMatchObject({ enabled: true, sent: 1 });

  const mail = await waitForMail(
    (m) => m.to.includes(E2E.customer.email) && m.subject.includes("Sepetinizde"),
  );
  await customer.goto(linkIn(mail, "/sepet?h="));
  await expect(customer.locator("text=Siparişinizi gözden geçirin")).toBeVisible();
  await expect
    .poll(
      async () => (await sql(`SELECT 1 FROM "CartReminder" WHERE "clickedAt" IS NOT NULL`)).length,
    )
    .toBe(1);

  await customer.goto("/siparis");
  await customer.locator("input[type=checkbox]").last().check();
  await customer.click("button:has-text('Siparişi ver')");
  await customer.waitForURL(/\/siparis\/YI-/);
  const orderNumber = customer.url().split("/").pop();

  const [linked] = await sql<{ orderNumber: string }>(
    `SELECT o."orderNumber" FROM "CartReminder" r JOIN "Order" o ON o.id = r."orderId"`,
  );
  expect(linked?.orderNumber).toBe(orderNumber);
});
