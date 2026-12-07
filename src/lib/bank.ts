/** IBAN'ı dörtlü gruplar halinde okunur hale getirir */
export function formatIban(iban: string) {
  return iban
    .replace(/\s+/g, "")
    .replace(/(.{4})/g, "$1 ")
    .trim();
}

/** Havale bildirim durumları — müşteri ve panelde ortak */
export const TRANSFER_STATUS_META = {
  DECLARED: { label: "İnceleniyor", tone: "border-amber-line/30 bg-[#fbf3e3] text-amber-line" },
  CONFIRMED: { label: "Onaylandı", tone: "border-sage-500/25 bg-sage-50 text-sage-600" },
  REJECTED: { label: "Doğrulanamadı", tone: "border-flame-100 bg-flame-50 text-flame-700" },
} as const;
