import { E2E } from "./env";
import { adminState, customerState, login, test } from "./helpers";

// Yönetici ve hazır müşteri bir kez giriş yapar; senaryolar bu oturumları kullanır
// (giriş sayısı istek sınırına takılmasın).

test("yönetici girişi", async ({ page }) => {
  await login(page, E2E.admin.email, E2E.admin.password);
  await page.context().storageState({ path: adminState });
});

test("müşteri girişi", async ({ page }) => {
  await login(page, E2E.customer.email, E2E.customer.password);
  await page.context().storageState({ path: customerState });
});
