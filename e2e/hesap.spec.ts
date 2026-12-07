import { E2E } from "./env";
import { anonymousPage, expect, humanPause, sql, test, waitForMail } from "./helpers";

/** Kayıt, hesap bilgileri ve KVKK: verilerimi indir, hesabımı kapat */
test.describe.configure({ mode: "serial" });

const email = `kayit-${Date.now()}@e2e.test`;
const password = "e2e-kayit-1";

test("bireysel kayıt ve hoş geldin e-postası", async ({ page }) => {
  await page.goto("/kayit");
  await page.click("text=Bireysel");
  await page.fill("[name=name]", "Kayıt Deneme");
  await page.fill("[name=email]", email);
  await page.fill("[name=phone]", "05559876543");
  await page.fill("[name=password]", password);
  await page.fill("[name=passwordRepeat]", password);
  await humanPause();
  await page.click("button[type=submit]");
  await page.waitForURL("**/hesabim**");
  await waitForMail((m) => m.to.includes(email) && m.subject.includes("Hesabınız açıldı"));
});

test("bot tuzağı: çok hızlı gönderilen kayıt reddedilir", async ({ page }) => {
  await page.goto("/kayit");
  await page.click("text=Bireysel");
  await page.fill("[name=name]", "Bot");
  await page.fill("[name=email]", `bot-${Date.now()}@e2e.test`);
  await page.fill("[name=phone]", "05550000000");
  await page.fill("[name=password]", "botsifre12");
  await page.fill("[name=passwordRepeat]", "botsifre12");
  await page.click("button[type=submit]");
  await expect(page.locator("text=Kayıt tamamlanamadı")).toBeVisible();
});

test("verilerimi indir ve hesabımı kapat", async ({ browser }) => {
  const page = await anonymousPage(browser);
  await page.goto("/giris");
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click("button[type=submit]");
  await page.waitForURL("**/hesabim**");

  await page.goto("/hesabim/bilgiler");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.click("text=Verilerimi indir"),
  ]);
  const data = JSON.parse(
    await (await download.createReadStream())
      .toArray()
      .then((c) => Buffer.concat(c).toString("utf8")),
  );
  expect(data.hesap.eposta).toBe(email);
  expect(JSON.stringify(data)).not.toContain("passwordHash");

  await page.click("text=Hesabımı kapat");
  await page.fill("#close-password", "yanlis-sifre");
  await page.locator("#verilerim input[type=checkbox]").check();
  await page.click("text=Hesabımı kalıcı olarak kapat");
  await expect(page.locator("text=Şifre hatalı.")).toBeVisible();

  await page.fill("#close-password", password);
  await page.click("text=Hesabımı kalıcı olarak kapat");
  await page.waitForURL("**/hesap-kapatildi");

  const [user] = await sql<{ name: string; phone: string | null }>(
    `SELECT name, phone FROM "User" WHERE "deletedAt" IS NOT NULL ORDER BY "deletedAt" DESC LIMIT 1`,
  );
  expect(user).toMatchObject({ name: "Kapatılmış hesap", phone: null });
  await waitForMail((m) => m.to.includes(email) && m.subject.includes("Hesabınız kapatıldı"));
  await waitForMail((m) => m.to.includes(E2E.adminNotify) && m.body.includes(email));

  // Eski bilgilerle giriş yapılamaz
  await page.goto("/giris");
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click("button[type=submit]");
  await expect(page.locator("text=E-posta veya şifre hatalı")).toBeVisible();
});
