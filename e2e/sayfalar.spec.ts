import { adminState, anonymousPage, expect, pageAs, test } from "./helpers";

/**
 * Bilgi sayfaları: menü ve alt bilgi, canlı bloklar (ölçüler, ürünler, kargo,
 * SSS, iletişim), değişkenler, panelden düzenleme.
 */

test("menü ve alt bilgiden yardım sayfalarına gidilir, canlı bloklar dolu", async ({ browser }) => {
  const page = await anonymousPage(browser);
  await page.goto("/");
  const menu = page.getByRole("navigation", { name: "Ana menü" }).first();
  for (const label of [
    "Ürünler",
    "Hakkımızda",
    "Nasıl Sipariş Verilir",
    "Tasarım Rehberi",
    "İletişim",
  ]) {
    await expect(menu.getByRole("link", { name: label })).toBeVisible();
  }
  for (const group of ["Kurumsal", "Yardım", "Yasal"]) {
    await expect(page.locator("footer").getByText(group, { exact: true })).toBeVisible();
  }

  await menu.getByRole("link", { name: "Tasarım Rehberi" }).click();
  await page.waitForURL("**/tasarim-rehberi");
  const sizes = page.locator("table", { hasText: "Baskı ölçüsü" });
  await expect(sizes).toContainText("Tek Kanca Yaka İpi");
  await expect(sizes).toContainText("90 × 130 mm");
  await expect(page.locator("main")).not.toContainText("[[");

  await page.goto("/nasil-siparis-verilir");
  await expect(page.locator("main a[href='/urun/tek-kanca-yaka-ipi']").first()).toBeVisible();
  // {{uretim_suresi}} panelde girilen 5 iş günüyle dolar
  await expect(page.locator("main")).toContainText("5 iş günü");
  await expect(page.locator("main")).not.toContainText("{{");

  await page.goto("/kargo-ve-teslimat");
  await expect(page.locator("main")).toContainText("5 iş günü (baskı onayından sonra)");

  await page.goto("/iletisim");
  await expect(page.locator("main")).toContainText("ECR Etkinlik Bilgisayar Ltd. Şti.");
});

test("SSS sayfası: kategoriler, açılır cevaplar ve Google için soru-cevap verisi", async ({
  browser,
}) => {
  const page = await anonymousPage(browser);
  await page.goto("/sss");
  await expect(page.locator("main h3", { hasText: "Tasarım" })).toBeVisible();
  const question = page.locator("summary", { hasText: "Hangi dosya türlerini yükleyebilirim?" });
  await question.click();
  await expect(page.locator("details[open]")).toContainText("100 MB");

  const ld = await page.locator('script[type="application/ld+json"]').allTextContents();
  const faq = ld.map((text) => JSON.parse(text)).find((data) => data["@type"] === "FAQPage");
  expect(faq?.mainEntity.length).toBeGreaterThanOrEqual(10);
});

test("dar ekranda menü açılır, sayfa değişince kapanır", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto("/");
  await page.getByRole("button", { name: "Menü" }).click();
  const mobile = page.locator("#mobil-menu");
  await expect(mobile.getByRole("link", { name: "Kayıt ol" })).toBeVisible();
  await mobile.getByRole("link", { name: "Hakkımızda" }).click();
  await page.waitForURL("**/hakkimizda");
  await expect(mobile).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("panelden sayfa düzenlenir; sitenin kendi adresleri kullanılamaz", async ({ browser }) => {
  const admin = await pageAs(browser, adminState);
  await admin.goto("/yonetim/icerik");
  await admin.getByRole("button", { name: "Sayfalar" }).click();
  const card = admin.locator("article", { hasText: "/hakkimizda" });
  await expect(card).toContainText("Kurumsal");
  await card.getByRole("button", { name: "Düzenle" }).click();

  const content = admin.locator("textarea.font-mono");
  await content.fill(
    `${await content.inputValue()}\n\n## Referanslarımız\n\n**E2E Fuarcılık** ile çalıştık. [Bize yazın](/iletisim)`,
  );
  await admin.getByRole("button", { name: "Kaydet" }).click();
  await expect(admin.locator("textarea.font-mono")).toHaveCount(0);

  const visitor = await anonymousPage(browser);
  await visitor.goto("/hakkimizda");
  await expect(visitor.locator("main h2", { hasText: "Referanslarımız" })).toBeVisible();
  await expect(visitor.locator("main strong", { hasText: "E2E Fuarcılık" })).toBeVisible();

  // Yeni sayfa sitenin kendi adresini (/sepet) alamaz
  await admin.getByRole("button", { name: "+ Sayfa ekle" }).click();
  const dialog = admin.getByRole("dialog");
  await dialog.locator("input.field").first().fill("Deneme");
  await dialog.locator("input.spec").first().fill("sepet");
  await dialog.getByRole("button", { name: "Kaydet" }).click();
  await expect(admin.getByText("Bu adres sitenin kendi sayfalarından birine ait.")).toBeVisible();
});
