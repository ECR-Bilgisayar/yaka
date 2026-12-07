import { E2E } from "./env";
import {
  adminState,
  anonymousPage,
  expect,
  humanPause,
  linkIn,
  pageAs,
  test,
  waitForMail,
} from "./helpers";

/**
 * Teklif talebi → yönetici siparişe çevirir → yeni müşteriye hesap açılır →
 * müşteri şifresini belirler, fatura bilgilerini girip sözleşmeyi onaylar.
 */
test.describe.configure({ mode: "serial" });

const email = `teklif-${Date.now()}@e2e.test`;
const company = "Teklif Fuarcılık A.Ş.";

test("ziyaretçi teklif ister; yönetici ve ziyaretçi e-posta alır", async ({ page }) => {
  await page.goto("/teklif");
  await page.fill("input[name=name]", "Teklif Deneme");
  await page.fill("input[name=companyName]", company);
  await page.fill("input[name=email]", email);
  await page.fill("input[name=phone]", "05321112233");
  await page.fill("input[name=quantity]", "500");
  await page.fill("textarea[name=message]", "Fuar için çift kanca, iki yüz baskı.");
  await humanPause();
  await page.click("button[type=submit]");
  await expect(page.locator("text=Talebiniz bize ulaştı")).toBeVisible();

  await waitForMail((m) => m.to.includes(E2E.adminNotify) && m.body.includes(company));
  await waitForMail((m) => m.to.includes(email));
});

test("yönetici teklifi siparişe çevirir; müşteriye davet gider", async ({ browser }) => {
  const admin = await pageAs(browser, adminState);
  await admin.goto("/yonetim/teklifler");
  await admin.locator("article", { hasText: email }).locator("text=Siparişe çevir").click();
  await admin.waitForURL("**/siparis");

  const line = (await admin.locator("select[id^='product-']").first().getAttribute("id"))!.split(
    "-",
  )[1];
  await expect(admin.locator(`#qty-${line}`)).toHaveValue("500");
  await admin.fill(`#price-${line}`, "21,50");
  await admin.check("text=Teslimat adresini şimdi gir");
  await admin.fill("#addr-city", "İzmir");
  await admin.fill("#addr-district", "Bayraklı");
  await admin.fill("#addr-line", "Fuar Alanı Sok. No:5 Kat:2");
  await admin.click("button:has-text('Siparişi oluştur')");
  await admin.waitForURL(/\/yonetim\/siparisler\/[a-z0-9]+$/);
  await expect(admin.locator("text=teklif talebinden").first()).toBeVisible();
});

test("müşteri şifresini belirler, fatura bilgisini girip sözleşmeyi onaylar", async ({
  browser,
}) => {
  const invite = await waitForMail(
    (m) => m.to.includes(email) && m.body.includes("/sifre-yenile?"),
  );
  const page = await anonymousPage(browser);
  await page.goto(linkIn(invite, "/sifre-yenile?"));
  await page.fill("#password", "teklif-sifre-1");
  await page.fill("#passwordRepeat", "teklif-sifre-1");
  await page.click("button[type=submit]");
  await page.waitForURL("**/giris?sifre=yenilendi");

  await page.fill("#email", email);
  await page.fill("#password", "teklif-sifre-1");
  await page.click("button[type=submit]");
  await page.waitForURL("**/hesabim**");

  await page.goto("/hesabim");
  await page.locator("a", { hasText: /YI-/ }).first().click();
  await page.waitForURL(/\/hesabim\/YI-/);
  const orderNumber = page.url().split("/").pop()!.split("?")[0]!;

  // Ödeme, onay adımı tamamlanmadan açılmaz
  await expect(page.locator("#odeme")).toHaveCount(0);
  const confirm = page.locator("#sozlesme");
  // Tekliften bilinenler (firma, adres) hazır gelir; eksikler doldurulur
  await expect(confirm.locator("#billing-companyName")).toHaveValue(company);
  for (const [key, value] of [
    ["taxOffice", "Konak"],
    ["taxNumber", "1234567890"],
    ["recipient", "Teklif Deneme"],
    ["phone", "05321112233"],
    ["city", "İzmir"],
    ["district", "Bayraklı"],
    ["line", "Fuar Alanı Sok. No:5 Kat:2"],
  ]) {
    const field = confirm.locator(`#billing-${key}`);
    if (!(await field.inputValue())) await field.fill(value!);
  }
  await confirm.locator("input[type=checkbox]").last().check();
  await page.click("text=Siparişi onaylıyorum");
  await expect(page.locator("text=Onayladığım sözleşme")).toBeVisible();
  await expect(page.locator("#odeme")).toBeVisible();

  const mail = await waitForMail(
    (m) => m.to.includes(email) && m.subject.includes("Mesafeli satış sözleşmeniz"),
  );
  const contract = mail.attachments[0]?.content ?? "";
  expect(contract).toContain(orderNumber);
  expect(contract).toContain(company);
});
