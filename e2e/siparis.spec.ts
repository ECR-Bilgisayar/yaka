import { E2E } from "./env";
import {
  adminState,
  customerState,
  expect,
  makePng,
  orderId,
  pageAs,
  test,
  waitForMail,
} from "./helpers";

/**
 * Sitedeki siparişin baştan sona akışı:
 * sepet → ödeme adımı (sözleşme onayı) → havale bildirimi → yönetici onayı →
 * baskı onay görseli → müşteri onayı → kargo.
 */
test.describe.configure({ mode: "serial" });

let orderNumber = "";

test("müşteri sipariş verir; sözleşme e-postaya eklenir", async ({ browser }) => {
  const customer = await pageAs(browser, customerState);
  await customer.goto("/urun/tek-kanca-yaka-ipi");
  await customer.click("button:has-text('Sepete ekle')");
  await customer.waitForURL("**/sepet");

  await customer.goto("/siparis");
  // Kayıtlı adres hazır seçili gelir; son kutu sözleşme onayı
  await customer.locator("input[type=checkbox]").last().check();
  await customer.click("button:has-text('Siparişi ver')");
  await customer.waitForURL(/\/siparis\/YI-/);
  orderNumber = customer.url().split("/").pop()!;

  const mail = await waitForMail(
    (m) => m.to.includes(E2E.customer.email) && m.subject.includes(orderNumber),
  );
  const contract = mail.attachments.find((a) => a.filename.includes("mesafeli-satis"));
  expect(contract?.content).toContain(orderNumber);
  expect(contract?.content).toContain("E2E sözleşme metni");
  expect(contract?.content).toContain("ECR Etkinlik Bilgisayar Ltd. Şti.");

  await waitForMail((m) => m.to.includes(E2E.adminNotify) && m.subject.includes(orderNumber));
});

test("havale bildirimi ve yönetici onayı", async ({ browser }) => {
  const customer = await pageAs(browser, customerState);
  await customer.goto(`/hesabim/${orderNumber}`);
  await expect(customer.locator("#odeme")).toBeVisible();
  await customer.fill("#bankName", "E2E Bankası");
  await customer.click("text=Havaleyi bildir");
  await expect(customer.locator("text=havale bildiriminizi").first()).toBeVisible();

  const admin = await pageAs(browser, adminState);
  await admin.goto(`/yonetim/siparisler/${await orderId(orderNumber)}`);
  await admin.click("text=Hesaba geçti, onayla");
  await expect(admin.locator("text=Onaylandı").first()).toBeVisible();
  await waitForMail((m) => m.to.includes(E2E.customer.email) && m.body.includes("Ödeme Alındı"));
});

test("onay görseli gönderilir, müşteri onaylar", async ({ browser }) => {
  const admin = await pageAs(browser, adminState);
  await admin.goto(`/yonetim/siparisler/${await orderId(orderNumber)}`);
  await admin
    .locator('form:has-text("Onay görselini gönder") input[type=file]')
    .setInputFiles({ name: "onay-gorseli.png", mimeType: "image/png", buffer: makePng() });
  await expect(admin.locator("text=onay-gorseli.png").first()).toBeVisible();
  await admin.click("text=Müşteriye gönder");
  await expect(admin.locator("text=Yeni sürüm gönder")).toBeVisible();

  const customer = await pageAs(browser, customerState);
  await customer.goto(`/hesabim/${orderNumber}`);
  const proof = customer.locator("#onay");
  await expect(proof.locator("img")).toBeVisible();
  const approve = customer.locator("text=Onaylıyorum, üretime alın");
  await expect(approve).toBeDisabled();
  await proof.locator("input[type=checkbox]").check();
  await approve.click();
  await expect(customer.locator("span.badge", { hasText: "Onaylandı" }).first()).toBeVisible();
  // Onayla üretim başlar: panelde girilen üretim süresine göre tahmini kargo tarihi
  await expect(customer.locator("text=Tahmini kargoya veriliş")).toBeVisible();
});

test("kargo bilgisi girilir, müşteri takip eder", async ({ browser }) => {
  const admin = await pageAs(browser, adminState);
  await admin.goto(`/yonetim/siparisler/${await orderId(orderNumber)}`);
  await admin.fill("#carrier", "Yurtiçi Kargo");
  await admin.fill("#trackingNumber", "E2E123456");
  await admin.fill("#trackingUrl", "https://example.com/takip/E2E123456");
  await admin.click("text=Kargoya verildi");
  await expect(admin.locator("text=+ Ek koli gir")).toBeVisible();

  const customer = await pageAs(browser, customerState);
  await customer.goto(`/hesabim/${orderNumber}`);
  await expect(customer.locator("span.badge", { hasText: "Kargoda" }).first()).toBeVisible();
  await expect(customer.locator("text=Takip et")).toBeVisible();

  // Onaylanan sözleşme sipariş sayfasından açılır, başkası açamaz
  const contract = await customer.request.get(`/hesabim/${orderNumber}/sozlesme`);
  expect(contract.status()).toBe(200);
  expect(await contract.text()).toContain(orderNumber);
  const adminView = await admin.request.get(`/hesabim/${orderNumber}/sozlesme`);
  expect(adminView.status()).toBe(404);
});

test("fatura yüklenir; müşteri e-postayla alır ve sipariş sayfasından indirir", async ({
  browser,
}) => {
  const admin = await pageAs(browser, adminState);
  await admin.goto("/yonetim");
  await expect(admin.locator("text=faturası henüz yüklenmedi")).toBeVisible();

  await admin.goto(`/yonetim/siparisler/${await orderId(orderNumber)}`);
  const panel = admin.locator("#fatura");
  await panel.locator("input[type=file]").setInputFiles({
    name: "fatura-E2E2026000001.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4\n% E2E fatura\n%%EOF\n"),
  });
  await expect(panel.locator("text=fatura-E2E2026000001.pdf")).toBeVisible();
  await panel.locator("#invoice-number").fill("E2E2026000001");
  await panel.locator("button:has-text('Faturayı ekle')").click();
  await expect(panel.locator("a", { hasText: "E2E2026000001" })).toBeVisible();

  const mail = await waitForMail(
    (m) => m.to.includes(E2E.customer.email) && m.subject.includes("Faturanız"),
  );
  expect(mail.attachments.map((a) => a.filename)).toContain("fatura-E2E2026000001.pdf");
  await expect(panel.locator("text=E-postayla gönderildi")).toBeVisible({ timeout: 20_000 });

  const customer = await pageAs(browser, customerState);
  await customer.goto(`/hesabim/${orderNumber}`);
  const invoices = customer.locator("#faturalar");
  await expect(invoices).toContainText("E2E2026000001");
  const href = await invoices.locator("a", { hasText: "İndir" }).getAttribute("href");
  const file = await customer.request.get(href!);
  expect(file.status()).toBe(200);
  expect((await file.body()).toString()).toContain("%PDF");

  // Başkası indiremez
  const stranger = await browser.newContext({ baseURL: E2E.baseURL });
  expect((await stranger.request.get(href!)).status()).toBe(403);
});
