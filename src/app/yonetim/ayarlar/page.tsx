import { prisma } from "@/lib/prisma";
import { SettingsForm, type SettingRow } from "./_components/settings-form";

export const metadata = { title: "Ayarlar" };

/** Ayarları panelde anlamlı gruplara ayırır */
const GROUPS: Array<{ title: string; hint?: string; keys: string[] }> = [
  {
    title: "Fiyat & vergi",
    keys: ["tax_rate", "prices_include_tax", "min_order_quantity", "quote_threshold_quantity"],
  },
  {
    title: "Üretim & onay",
    hint: "Süreler netleşmeden site teslim tarihi vaat etmez.",
    keys: [
      "production_days",
      "express_production_days",
      "proof_required",
      "proof_expiry_days",
      "included_revisions",
    ],
  },
  {
    title: "Kargo",
    keys: ["shipping_carrier", "shipping_flat_fee", "free_shipping_threshold"],
  },
  {
    title: "Ödeme",
    keys: ["bank_transfer_enabled"],
  },
  {
    title: "Şirket & iletişim",
    hint: "Mesafeli satış sözleşmesi ve KVKK metinleri bu bilgileri kullanır.",
    keys: [
      "company_legal_name",
      "company_tax_office",
      "company_tax_number",
      "company_address",
      "whatsapp_number",
    ],
  },
];

export default async function SettingsPage() {
  const settings = await prisma.setting.findMany();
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
          Boş bıraktığınız alanlar sitede gösterilmez. Örneğin üretim süresi girilmediği sürece
          ürün sayfasında teslim süresi vaadi yer almaz.
        </p>
      </header>

      <SettingsForm groups={groups} />
    </div>
  );
}
