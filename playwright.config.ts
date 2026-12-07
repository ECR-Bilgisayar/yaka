import { defineConfig, devices } from "@playwright/test";

import { E2E, serverEnv } from "./e2e/env";

/**
 * Uçtan uca testler: `pnpm test:e2e` (önce e2e/prepare.ts test veritabanını
 * sıfırlar). Gereken tek şey ayrı bir PostgreSQL veritabanı:
 *   E2E_DATABASE_URL=postgresql://…/yaka_test pnpm test:e2e
 *
 * Senaryolar aynı veritabanını paylaştığı için sırayla (tek işçi) çalışır.
 * Site `next dev` ile açılır: üretim modu yalnızca HTTPS çerezi kabul ediyor.
 */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: E2E.baseURL,
    locale: "tr-TR",
    timezoneId: "Europe/Istanbul",
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
  },
  projects: [
    { name: "giris", testMatch: /auth\.setup\.ts/ },
    { name: "senaryolar", dependencies: ["giris"], testMatch: /.*\.spec\.ts/ },
  ],
  webServer: [
    {
      command: "node e2e/smtp-sink.mjs",
      port: E2E.smtpPort,
      env: { E2E_SMTP_PORT: String(E2E.smtpPort) },
      reuseExistingServer: false,
    },
    {
      command: `pnpm exec next dev -p ${E2E.port}`,
      url: `${E2E.baseURL}/giris`,
      env: serverEnv(),
      timeout: 240_000,
      reuseExistingServer: false,
    },
  ],
});
