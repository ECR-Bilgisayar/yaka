/**
 * Uçtan uca test hazırlığı — `pnpm test:e2e` testlerden önce çalıştırır.
 *
 *   1. Test veritabanını sıfırlar (boşsa yalnızca migration'ları uygular) ve
 *      seed'i çalıştırır.
 *   2. Testlerin ihtiyaç duyduğu verileri ekler: fiyatlar, havale hesabı,
 *      sözleşme metni, şirket bilgileri, sepet hatırlatması, kayıtlı müşteri.
 *   3. Önceki çalıştırmanın e-postalarını ve oturum dosyalarını siler.
 *
 * Yalnızca adında "test" geçen veritabanında çalışır (bkz. env.ts).
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import pg from "pg";

import { E2E, assertTestDatabase } from "./env";

const root = path.resolve(".");

async function main() {
  assertTestDatabase(E2E.databaseUrl);

  const env = {
    ...process.env,
    DATABASE_URL: E2E.databaseUrl,
    SEED_ADMIN_EMAIL: E2E.admin.email,
    SEED_ADMIN_PASSWORD: E2E.admin.password,
  };
  const run = (command: string) => execSync(command, { cwd: root, env, stdio: "inherit" });

  const client = new pg.Client({ connectionString: E2E.databaseUrl });
  await client.connect();

  // Boş (yeni oluşturulmuş) veritabanında yalnızca migration'lar uygulanır;
  // önceki çalıştırmadan kalan veritabanı sıfırlanır.
  const [{ count }] = (
    await client.query<{ count: string }>(
      `SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public'`,
    )
  ).rows as [{ count: string }];
  if (Number(count) === 0) {
    console.log("[e2e] boş test veritabanı, migration'lar uygulanıyor…");
    run("pnpm exec prisma migrate deploy");
  } else {
    console.log("[e2e] test veritabanı sıfırlanıyor…");
    run("pnpm exec prisma migrate reset --force");
  }
  run("pnpm exec prisma db seed");
  const id = (prefix: string) => `${prefix}${Math.random().toString(36).slice(2, 14)}`;

  async function setSetting(key: string, value: unknown) {
    await client.query(
      `INSERT INTO "Setting" ("key", "value", "updatedAt") VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value", "updatedAt" = NOW()`,
      [key, JSON.stringify(value)],
    );
  }

  // Fiyatlar: yaka ipleri kademeye göre ucuzlar, kartlar sabit
  await client.query(`
  UPDATE "PriceTier" t SET "unitPrice" = CASE
    WHEN p."kind" = 'LANYARD' THEN GREATEST(12, 30 - t."minQuantity" / 100)
    ELSE 6 END,
    "requiresQuote" = false
  FROM "Product" p WHERE p.id = t."productId"`);

  await client.query(
    `INSERT INTO "BankAccount" (id, "bankName", "accountHolder", iban, "updatedAt")
   VALUES ($1, 'E2E Bankası', 'ECR Etkinlik Bilgisayar', 'TR00 0000 0000 0000 0000 0000 00', NOW())`,
    [id("bank")],
  );

  await client.query(
    `UPDATE "SitePage" SET content = $1, "isActive" = true, "updatedAt" = NOW() WHERE slug = 'mesafeli-satis-sozlesmesi'`,
    [
      "MADDE 1 — TARAFLAR\nSatıcı ve alıcı bilgileri yukarıdadır.\n\nMADDE 2 — KONU\nE2E sözleşme metni.",
    ],
  );
  // Bilgi sayfaları ve SSS'ler seed'de taslak açılır; testte yayında olsun
  await client.query(`UPDATE "SitePage" SET "isActive" = true WHERE "group" <> 'LEGAL'`);
  await client.query(`UPDATE "Faq" SET "isActive" = true`);
  await setSetting("company_legal_name", "ECR Etkinlik Bilgisayar Ltd. Şti.");
  await setSetting("company_tax_office", "Kadıköy");
  await setSetting("company_tax_number", "1234567890");
  await setSetting("company_address", "Test Mah. Deneme Sok. No:1 İstanbul");
  await setSetting("notification_email", E2E.adminNotify);
  await setSetting("abandoned_cart_enabled", true);
  await setSetting("abandoned_cart_delay_hours", 3);

  // Kayıtlı kurumsal müşteri (kayıtlı adresiyle)
  const customerId = id("user");
  await client.query(
    `INSERT INTO "User" (id, email, name, phone, role, "accountType", "passwordHash", "emailVerified", "updatedAt")
   VALUES ($1, $2, $3, '05551112233', 'CUSTOMER', 'CORPORATE', $4, NOW(), NOW())`,
    [
      customerId,
      E2E.customer.email,
      E2E.customer.name,
      await bcrypt.hash(E2E.customer.password, 10),
    ],
  );
  await client.query(
    `INSERT INTO "CompanyProfile" (id, "userId", "companyName", "taxOffice", "taxNumber", "updatedAt")
   VALUES ($1, $2, $3, 'Moda', '9876543210', NOW())`,
    [id("comp"), customerId, E2E.customer.company],
  );
  await client.query(
    `INSERT INTO "Address" (id, "userId", kind, title, recipient, phone, city, district, line, "isDefault", "updatedAt")
   VALUES ($1, $2, 'SHIPPING', 'Merkez ofis', $3, '05551112233', 'İstanbul', 'Kadıköy', 'Moda Cad. No:1 D:2', true, NOW())`,
    [id("addr"), customerId, E2E.customer.name],
  );

  await client.end();

  for (const dir of [E2E.mailDir, E2E.stateDir]) {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
  }
  console.log("[e2e] hazır");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
