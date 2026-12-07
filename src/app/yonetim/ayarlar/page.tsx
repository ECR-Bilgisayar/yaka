import { prisma } from "@/lib/prisma";
import { SettingsForm, type SettingRow } from "./_components/settings-form";
import { CommerceManager } from "./_components/commerce-manager";

export const metadata = { title: "Ayarlar" };

/** Ayarları panelde anlamlı gruplara ayırır */
const GROUPS: Array<{ title: string; hint?: string; keys: string[] }> = [
  {
    title: "Fiyat & vergi",
    keys: ["tax_rate", "prices_include_tax", "min_order_quantity", "quote_threshold_quantity"],
  },
  {
    title: "Üretim & onay",
    hint: "Süreler netleşmeden site teslim tarihi vaat etmez. Onay bekleme süresi dolan siparişlerde müşteriye hatırlatma e-postası (son gün geçince; ikinci hatırlatma aşağıda yazan gün kadar sonra, 0 yazarsanız gitmez), yöneticiye liste gider (günlük görev; sunucuda CRON_SECRET tanımlı olmalı).",
    keys: [
      "production_days",
      "express_production_days",
      "proof_required",
      "proof_expiry_days",
      "proof_second_reminder_days",
      "included_revisions",
    ],
  },
  {
    title: "Kargo",
    hint: "Ücret kademeleri aşağıdaki Kargo ücretleri bölümünden yönetilir.",
    keys: ["shipping_carrier", "shipping_note"],
  },
  {
    title: "Ödeme",
    keys: ["bank_transfer_enabled", "moka_enabled", "moka_installments"],
  },
  {
    title: "Şirket & iletişim",
    hint: "Mesafeli satış sözleşmesi ve KVKK metinleri bu bilgileri kullanır.",
    keys: [
      "company_legal_name",
      "company_tax_office",
      "company_tax_number",
      "company_address",
      "contact_email",
      "contact_phone",
      "whatsapp_number",
    ],
  },
  {
    title: "Bildirimler",
    hint: "Yeni sipariş ve teklif talepleri bu adrese e-postayla bildirilir. E-posta gönderimi için sunucuda SMTP bilgileri tanımlı olmalı.",
    keys: ["notification_email"],
  },
  {
    title: "Analitik",
    hint: "Kimlik girilince Google etiketi siteye eklenir; yalnızca çerez bandında “Kabul et” diyen ziyaretçilerde çalışır. Ürün görüntüleme, sepete ekleme, ödemeye başlama, sipariş (purchase), teklif talebi ve kayıt olayları gönderilir. Biçimi hatalı kimlik yok sayılır.",
    keys: ["ga_measurement_id", "google_ads_id"],
  },
  {
    title: "Sepet hatırlatma",
    hint: "Sepetinde ürün bırakıp sipariş vermeyen üyelere tek bir hatırlatma e-postası gider (72 saatten eski sepetlere gönderilmez). Her e-postada ret bağlantısı vardır; çıkan müşteriye bir daha gönderilmez. Kurumsal (tacir/esnaf) alıcılara önceden onay gerekmez; bireysel müşteriler için hukuk danışmanınıza teyit ettirin. Çalışması için sunucuda CRON_SECRET tanımlı olmalı.",
    keys: ["abandoned_cart_enabled", "abandoned_cart_delay_hours"],
  },
];

export default async function SettingsPage() {
  const [settings, accounts, rates] = await Promise.all([
    prisma.setting.findMany(),
    prisma.bankAccount.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.shippingRate.findMany({ orderBy: { minSubtotal: "asc" } }),
  ]);
  const byKey = new Map(settings.map((setting) => [setting.key, setting]));

  const groups = GROUPS.map((group) => ({
    title: group.title,
    hint: group.hint,
    rows: group.keys
      .map((key) => {
        const setting = byKey.get(key);
        if (!setting) return null;
        return {
          key: setting.key,
          label: setting.label ?? setting.key,
          value: setting.value as SettingRow["value"],
        } satisfies SettingRow;
      })
      .filter((row): row is SettingRow => row !== null),
  }));

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Ayarlar</h1>
        <p className="text-ink-muted mt-1 max-w-2xl text-sm">
          Boş bıraktığınız alanlar sitede gösterilmez. Örneğin üretim süresi girilmediği sürece ürün
          sayfasında teslim süresi vaadi yer almaz.
        </p>
      </header>

      <SettingsForm groups={groups} />

      <CommerceManager
        accounts={accounts.map((account) => ({
          id: account.id,
          bankName: account.bankName,
          branch: account.branch,
          accountHolder: account.accountHolder,
          iban: account.iban,
          currency: account.currency,
          isActive: account.isActive,
          sortOrder: account.sortOrder,
        }))}
        rates={rates.map((rate) => ({
          id: rate.id,
          label: rate.label,
          minSubtotal: Number(rate.minSubtotal),
          maxSubtotal: rate.maxSubtotal === null ? null : Number(rate.maxSubtotal),
          fee: Number(rate.fee),
          isActive: rate.isActive,
          sortOrder: rate.sortOrder,
        }))}
      />
    </div>
  );
}
