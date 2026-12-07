/**
 * Siparişin ödeme ve baskı onayına açılmadan önce müşteriden beklediği
 * adımlar. Saf fonksiyonlar — sunucuda (kontrol) ve sayfada (form) aynı
 * kural kullanılır.
 *
 *   1. Mesafeli satış sözleşmesi onayı — herkes. Sitedeki siparişte ödeme
 *      adımında alınır; tekliften açılan siparişte sipariş sayfasında.
 *   2. Fatura bilgileri — yalnızca KURUMSAL hesapla tekliften açılan
 *      siparişte. Sitedeki siparişte kurumsal hesap kayıtta firma bilgisini,
 *      ödeme adımında fatura adresini zaten veriyor; tekliften açılan
 *      siparişte bunlar eksik kalıyordu.
 */

/** Kurumsal siparişin faturaya esas, sipariş anında dondurulan bilgileri */
export type CorporateBilling = {
  companyName: string;
  taxOffice: string;
  taxNumber: string;
  isEInvoice: boolean;
  recipient: string;
  phone: string;
  city: string;
  district: string;
  line: string;
  postCode?: string;
};

const filled = (value: unknown) => typeof value === "string" && value.trim().length > 0;

/** Siparişin fatura alanında kurumsal fatura için gereken her şey var mı */
export function hasCorporateBilling(snapshot: unknown): snapshot is CorporateBilling {
  if (!snapshot || typeof snapshot !== "object") return false;
  const value = snapshot as Record<string, unknown>;
  return ["companyName", "taxOffice", "taxNumber", "city", "district", "line"].every((key) =>
    filled(value[key]),
  );
}

type OrderLike = {
  status: string;
  termsAcceptedAt: Date | null;
  billingSnapshot: unknown;
  user: { accountType: string } | null;
  quote: { id: string } | null;
};

export function requiresTermsAcceptance(order: Pick<OrderLike, "status" | "termsAcceptedAt">) {
  return !order.termsAcceptedAt && order.status !== "CANCELLED";
}

export function requiresBillingInfo(order: OrderLike) {
  return (
    order.status !== "CANCELLED" &&
    order.quote !== null &&
    order.user?.accountType === "CORPORATE" &&
    !hasCorporateBilling(order.billingSnapshot)
  );
}

/** Ödeme bildirimi ve baskı onayı açılmadan önce müşteriden bir adım bekleniyor mu */
export function awaitsCustomerConfirmation(order: OrderLike) {
  return requiresTermsAcceptance(order) || requiresBillingInfo(order);
}

/** Vergi no (VKN, 10 hane) ya da şahıs şirketinde TC kimlik no (11 hane) */
export function isValidTaxNumber(value: string) {
  return /^\d{10,11}$/.test(value.replace(/\s/g, ""));
}
