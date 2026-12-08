import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";

import { PrismaClient } from "../src/generated/prisma/client";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
});

/**
 * Başlangıç verisi.
 *
 * Fiyatlar bilinçli olarak 0 bırakıldı — Mustafa Bey'in kararı gereği tüm
 * fiyatlar admin panelinden girilecek. Kademe sınırları önden oluşturuluyor ki
 * panelde sadece tutar yazılsın. Fiyat girilene kadar kademeler `requiresQuote`
 * işaretli, yani site fiyat uydurmak yerine teklif formuna yönlendiriyor.
 */

const TIER_BOUNDS: Array<{ min: number; max: number | null }> = [
  { min: 50, max: 100 },
  { min: 101, max: 250 },
  { min: 251, max: 500 },
  { min: 501, max: 1000 },
  { min: 1001, max: null },
];

async function seedOptions() {
  const definitions = [
    {
      code: "width",
      label: "İp Genişliği",
      inputType: "SELECT" as const,
      helpText: "Baskı alanı genişliği. Kurumsal siparişlerde en sık 20 mm tercih edilir.",
      sortOrder: 10,
      values: [
        { code: "10mm", label: "10 mm", sortOrder: 1 },
        { code: "15mm", label: "15 mm", sortOrder: 2 },
        { code: "20mm", label: "20 mm", sortOrder: 3, isDefault: true },
        { code: "25mm", label: "25 mm", sortOrder: 4 },
      ],
    },
    {
      code: "print_side",
      label: "Baskı Yüzü",
      inputType: "SELECT" as const,
      // Bu grup hem yaka ipinde hem kartta kullanılıyor; metin ürün tipinden bağımsız olmalı
      helpText: "Çift yüz baskıda tasarım ürünün her iki yüzüne uygulanır.",
      sortOrder: 20,
      values: [
        { code: "single", label: "Tek yüz", sortOrder: 1, isDefault: true },
        { code: "double", label: "Çift yüz", sortOrder: 2 },
      ],
    },
    {
      code: "print_tech",
      label: "Baskı Tekniği",
      inputType: "SELECT" as const,
      helpText: "Sublimasyon sınırsız renk verir; serigrafi düz renkli tasarımlarda daha ekonomiktir.",
      sortOrder: 30,
      values: [
        { code: "sublimation", label: "Sublimasyon", sortOrder: 1, isDefault: true },
        { code: "screen", label: "Serigrafi", sortOrder: 2 },
      ],
    },
    {
      code: "accessory",
      label: "Aksesuar",
      inputType: "MULTI" as const,
      helpText: "Birden fazla seçilebilir.",
      sortOrder: 40,
      values: [
        { code: "hook_classic", label: "Klasik metal kanca", sortOrder: 1, isDefault: true },
        { code: "hook_j", label: "J kanca", sortOrder: 2 },
        { code: "carabiner", label: "Karabina", sortOrder: 3 },
        { code: "clip", label: "Klips", sortOrder: 4 },
        { code: "yoyo", label: "Yoyo", sortOrder: 5 },
        { code: "card_holder", label: "Kartlık", sortOrder: 6 },
        { code: "breakaway", label: "Emniyet klipsi", sortOrder: 7 },
        { code: "stopper", label: "Stoper", sortOrder: 8 },
      ],
    },
    {
      code: "card_pouch",
      label: "Yaka Poşeti",
      inputType: "BOOLEAN" as const,
      helpText: "Ofset kart siparişlerinde kartı korumak için şeffaf yaka poşeti eklenebilir.",
      sortOrder: 50,
      values: [
        { code: "no", label: "İstemiyorum", sortOrder: 1, isDefault: true },
        { code: "yes", label: "Evet, yaka poşeti ekle", sortOrder: 2 },
      ],
    },
    {
      // Ekspres seçeneği kapalı başlar: panelde Seçenekler'den ücreti girilip
      // açılınca ürün sayfasında görünür (süre Ayarlar › ekspres üretim süresi)
      code: "production_speed",
      label: "Üretim süresi",
      inputType: "SELECT" as const,
      helpText: "Ekspres üretimde siparişiniz sıradaki işlerin önüne alınır.",
      sortOrder: 60,
      values: [
        { code: "standard", label: "Standart", sortOrder: 1, isDefault: true },
        { code: "express", label: "Ekspres", sortOrder: 2, isActive: false },
      ],
    },
  ];

  const result: Record<string, string> = {};

  for (const def of definitions) {
    const option = await prisma.option.upsert({
      where: { code: def.code },
      update: {
        label: def.label,
        inputType: def.inputType,
        helpText: def.helpText,
        sortOrder: def.sortOrder,
      },
      create: {
        code: def.code,
        label: def.label,
        inputType: def.inputType,
        helpText: def.helpText,
        sortOrder: def.sortOrder,
      },
    });
    result[def.code] = option.id;

    for (const value of def.values) {
      await prisma.optionValue.upsert({
        where: { optionId_code: { optionId: option.id, code: value.code } },
        update: { label: value.label, sortOrder: value.sortOrder },
        create: {
          optionId: option.id,
          code: value.code,
          label: value.label,
          sortOrder: value.sortOrder,
          isDefault: "isDefault" in value ? Boolean(value.isDefault) : false,
          isActive: "isActive" in value ? Boolean(value.isActive) : true,
          // Fiyat farkları panelden girilecek
          unitPriceDelta: 0,
          setupFee: 0,
        },
      });
    }
  }

  return result;
}

async function seedProduct(
  data: {
    slug: string;
    kind: "LANYARD" | "CARD" | "SERVICE";
    name: string;
    summary: string;
    hookType?: "SINGLE" | "DOUBLE";
    printWidthMm?: number;
    printHeightMm?: number;
    sortOrder: number;
  },
  optionCodes: string[],
  optionIds: Record<string, string>,
) {
  const product = await prisma.product.upsert({
    where: { slug: data.slug },
    update: {
      name: data.name,
      summary: data.summary,
      hookType: data.hookType ?? null,
      printWidthMm: data.printWidthMm ?? null,
      printHeightMm: data.printHeightMm ?? null,
      sortOrder: data.sortOrder,
    },
    create: {
      slug: data.slug,
      kind: data.kind,
      name: data.name,
      summary: data.summary,
      hookType: data.hookType ?? null,
      printWidthMm: data.printWidthMm ?? null,
      printHeightMm: data.printHeightMm ?? null,
      minQuantity: 50,
      quantityStep: 50,
      sortOrder: data.sortOrder,
    },
  });

  for (const [index, code] of optionCodes.entries()) {
    const optionId = optionIds[code];
    if (!optionId) continue;
    await prisma.productOption.upsert({
      where: { productId_optionId: { productId: product.id, optionId } },
      update: { sortOrder: index },
      create: {
        productId: product.id,
        optionId,
        sortOrder: index,
        isRequired: code !== "accessory" && code !== "card_pouch" && code !== "production_speed",
      },
    });
  }

  for (const bound of TIER_BOUNDS) {
    await prisma.priceTier.upsert({
      where: {
        productId_minQuantity: { productId: product.id, minQuantity: bound.min },
      },
      update: {},
      create: {
        productId: product.id,
        minQuantity: bound.min,
        maxQuantity: bound.max,
        unitPrice: 0,
        // Fiyat panelden girilene kadar teklif formuna yönlendir
        requiresQuote: true,
      },
    });
  }

  return product;
}

async function seedSettings() {
  const settings: Array<{ key: string; value: unknown; label: string }> = [
    { key: "tax_rate", value: 20, label: "KDV oranı (%)" },
    { key: "prices_include_tax", value: false, label: "Fiyatlar KDV dahil gösterilsin mi" },
    { key: "min_order_quantity", value: 50, label: "Minimum sipariş adedi" },
    { key: "production_days", value: 5, label: "Standart üretim süresi (iş günü)" },
    { key: "express_production_days", value: null, label: "Ekspres üretim süresi (iş günü)" },
    { key: "shipping_carrier", value: null, label: "Anlaşmalı kargo firması" },
    { key: "shipping_note", value: null, label: "Kargo açıklaması (sitede gösterilir)" },
    { key: "bank_transfer_enabled", value: true, label: "Havale/EFT ile ödeme açık" },
    { key: "moka_enabled", value: false, label: "Kredi kartı (Moka) ile ödeme açık" },
    { key: "moka_installments", value: null, label: "Azami taksit sayısı" },
    { key: "proof_required", value: true, label: "Baskı öncesi dijital onay zorunlu" },
    { key: "proof_expiry_days", value: 7, label: "Onay bekleme süresi (gün)" },
    {
      key: "proof_second_reminder_days",
      value: 2,
      label: "İkinci onay hatırlatması, ilkinden kaç gün sonra (0 = gönderme)",
    },
    { key: "included_revisions", value: 2, label: "Tasarım hizmetinde dahil revizyon" },
    { key: "quote_threshold_quantity", value: null, label: "Bu adedin üstünde teklif formuna yönlendir" },
    { key: "whatsapp_number", value: null, label: "WhatsApp destek numarası" },
    { key: "company_legal_name", value: null, label: "Şirket ünvanı" },
    { key: "company_tax_office", value: null, label: "Vergi dairesi" },
    { key: "company_tax_number", value: null, label: "Vergi numarası" },
    { key: "company_address", value: null, label: "Şirket adresi" },
    { key: "contact_email", value: null, label: "İletişim e-postası (sitede gösterilir)" },
    { key: "contact_phone", value: null, label: "İletişim telefonu (sitede gösterilir)" },
    {
      key: "notification_email",
      value: null,
      label: "Yeni sipariş ve teklif bildirimlerinin gideceği e-posta (virgülle birden fazla)",
    },
    { key: "ga_measurement_id", value: null, label: "Google Analytics 4 ölçüm kimliği (G-…)" },
    { key: "google_ads_id", value: null, label: "Google Ads etiket kimliği (AW-…, isteğe bağlı)" },
    { key: "abandoned_cart_enabled", value: true, label: "Terk edilen sepet hatırlatması açık" },
    {
      key: "abandoned_cart_delay_hours",
      value: 3,
      label: "Sepete son dokunuştan kaç saat sonra hatırlatılsın",
    },
  ];

  for (const setting of settings) {
    await prisma.setting.upsert({
      where: { key: setting.key },
      update: { label: setting.label },
      create: {
        key: setting.key,
        value: setting.value as never,
        label: setting.label,
      },
    });
  }
}

/// Yasal sayfalar boş içerikle oluşturulur; metin gelince panelden doldurulur.
/// Boş sayfa sitede yayınlanmaz (isActive false).
async function seedSitePages() {
  const pages = [
    { slug: "mesafeli-satis-sozlesmesi", title: "Mesafeli Satış Sözleşmesi" },
    { slug: "kvkk-aydinlatma-metni", title: "KVKK Aydınlatma Metni" },
    { slug: "iade-ve-iptal-kosullari", title: "İade ve İptal Koşulları" },
    { slug: "gizlilik-politikasi", title: "Gizlilik Politikası" },
    { slug: "cerez-politikasi", title: "Çerez Politikası" },
  ];

  for (const page of pages) {
    await prisma.sitePage.upsert({
      where: { slug: page.slug },
      update: {},
      create: { slug: page.slug, title: page.title, content: "", isActive: false },
    });
  }
}

/// Kurumsal ve yardım sayfaları (Hakkımızda, Nasıl Sipariş Verilir, Tasarım
/// Rehberi…) ve taslak SSS'ler — prisma/site-pages.json. Taslak açılır, panelde
/// okunup yayına alınır. Var olan sayfaya / soruya dokunulmaz; yasal metinlerin
/// alt bilgideki sırası ayarlanır.
async function seedInfoPages() {
  type Seed = {
    pages: Array<{
      slug: string;
      title: string;
      group: "CORPORATE" | "HELP" | "LEGAL";
      sortOrder: number;
      showInMenu: boolean;
      description: string;
      content: string;
    }>;
    legalOrder: Record<string, number>;
    faqs: Array<{ category: string; question: string; answer: string }>;
  };
  const data = JSON.parse(
    readFileSync(path.join(import.meta.dirname, "site-pages.json"), "utf8"),
  ) as Seed;

  for (const page of data.pages) {
    await prisma.sitePage.upsert({
      where: { slug: page.slug },
      update: {},
      create: { ...page, isActive: false },
    });
  }
  for (const [slug, sortOrder] of Object.entries(data.legalOrder)) {
    await prisma.sitePage.updateMany({ where: { slug }, data: { group: "LEGAL", sortOrder } });
  }
  for (const [index, faq] of data.faqs.entries()) {
    const exists = await prisma.faq.count({ where: { question: faq.question } });
    if (exists === 0) {
      await prisma.faq.create({ data: { ...faq, isActive: false, sortOrder: (index + 1) * 10 } });
    }
  }
}

/// Açılış sayfaları taslak olarak açılır (prisma/landing-pages.json);
/// metin okunup panelden yayına alınır. Var olan sayfaya dokunulmaz.
async function seedLandingPages() {
  type Seed = {
    slug: string;
    sortOrder: number;
    productKind: "LANYARD" | "CARD" | null;
    showPriceTable: boolean;
    title: string;
    heading: string;
    description: string;
    intro: string;
    body: string;
    faqs: Array<{ question: string; answer: string }>;
  };
  const pages = JSON.parse(
    readFileSync(path.join(import.meta.dirname, "landing-pages.json"), "utf8"),
  ) as Seed[];

  for (const page of pages) {
    await prisma.landingPage.upsert({
      where: { slug: page.slug },
      update: {},
      create: { ...page, isActive: false },
    });
  }
}

async function seedAdmin() {
  const email = (process.env.SEED_ADMIN_EMAIL ?? "admin@yakaipi.local").toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`  admin zaten var: ${email}`);
    return;
  }

  const password = process.env.SEED_ADMIN_PASSWORD ?? randomBytes(9).toString("base64url");
  await prisma.user.create({
    data: {
      email,
      name: "Yönetici",
      role: "ADMIN",
      accountType: "CORPORATE",
      passwordHash: await bcrypt.hash(password, 12),
      emailVerified: new Date(),
    },
  });

  console.log(`\n  ✔ Admin hesabı oluşturuldu`);
  console.log(`    e-posta : ${email}`);
  console.log(`    şifre   : ${password}`);
  console.log(`    (ilk girişten sonra değiştirin)\n`);
}

async function main() {
  console.log("Seed başlıyor…");

  const optionIds = await seedOptions();
  console.log("  seçenekler hazır");

  await seedProduct(
    {
      slug: "tek-kanca-yaka-ipi",
      kind: "LANYARD",
      name: "Tek Kanca Yaka İpi",
      summary: "Tek kancalı, 90 cm boyunda kurumsal yaka ipi. Genişliği siz seçersiniz.",
      hookType: "SINGLE",
      // Ölçüler milimetre saklanır: 90 cm = 900 mm
      printWidthMm: 900,
      sortOrder: 1,
    },
    ["width", "print_side", "print_tech", "accessory", "production_speed"],
    optionIds,
  );

  await seedProduct(
    {
      slug: "cift-kanca-yaka-ipi",
      kind: "LANYARD",
      name: "Çift Kanca Yaka İpi",
      summary: "Çift kancalı, 92 cm boyunda kurumsal yaka ipi. Genişliği siz seçersiniz.",
      hookType: "DOUBLE",
      printWidthMm: 920,
      sortOrder: 2,
    },
    ["width", "print_side", "print_tech", "accessory", "production_speed"],
    optionIds,
  );

  await seedProduct(
    {
      slug: "pvc-kart",
      kind: "CARD",
      name: "PVC Kart",
      summary: "90 × 130 mm dikey PVC kart baskısı.",
      printWidthMm: 90,
      printHeightMm: 130,
      sortOrder: 3,
    },
    ["print_side", "production_speed"],
    optionIds,
  );

  // Ofset kartta yaka poşeti çapraz satışı — Mustafa Bey'in isteği
  await seedProduct(
    {
      slug: "ofset-kart",
      kind: "CARD",
      name: "Ofset Kart",
      summary: "100 × 140 mm dikey ofset kart baskısı.",
      printWidthMm: 100,
      printHeightMm: 140,
      sortOrder: 4,
    },
    ["print_side", "card_pouch", "production_speed"],
    optionIds,
  );

  console.log("  ürünler ve fiyat kademeleri hazır (tutarlar panelden girilecek)");

  await seedSettings();
  console.log("  ayarlar hazır");

  await seedSitePages();
  await seedInfoPages();
  console.log("  yasal sayfa taslakları hazır");

  await seedLandingPages();
  console.log("  açılış sayfası taslakları hazır");

  await seedAdmin();
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
