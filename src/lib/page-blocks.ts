/**
 * Bilgi sayfalarının canlı parçaları.
 *
 * Sayfa metni panelde yazılır, ama değişebilen bilgiler (üretim süresi,
 * ölçüler, kargo ücretleri, iletişim) metne elle yazılmaz: panelde
 * değişince sayfalar da kendiliğinden güncellensin.
 *
 *   [[blok]]           tek satırda: tablo / liste gibi canlı bölüm
 *   {{degisken}}       cümle içinde: ayardan gelen değer
 *
 * Panelde içerik düzenleyicisinin altında bu listeler yardım olarak görünür.
 */

export const PAGE_BLOCKS = {
  olculer: "Ürünlerin baskı ölçüleri, minimum adet ve ip genişlikleri",
  sablonlar: "İndirilebilir şablon ve örnek tasarımlar (İçerik › Dosyalar)",
  urunler: "Ürün listesi, ürün sayfalarına bağlantıyla",
  kargo: "Üretim süresi, kargo firması, kargo ücretleri ve açıklaması",
  sss: "Sık sorulan sorular (İçerik › SSS), kategorilere göre",
  iletisim: "Şirket ünvanı, adres, telefon, WhatsApp, e-posta",
} as const;

export type PageBlockName = keyof typeof PAGE_BLOCKS;

export function isPageBlock(name: string): name is PageBlockName {
  return name in PAGE_BLOCKS;
}

/** Metindeki [[blok]] adları (yalnızca tanınanlar) */
export function blocksIn(content: string): PageBlockName[] {
  const names = [...content.matchAll(/^\s*\[\[([a-z0-9-]+)\]\]\s*$/gm)].map((m) => m[1]!);
  return [...new Set(names.filter(isPageBlock))];
}

export const PAGE_VARIABLES = {
  uretim_suresi: "Standart üretim süresi, ör. “5 iş günü”",
  ekspres_suresi: "Ekspres üretim süresi, ör. “2 iş günü”",
  onay_suresi: "Baskı onayı bekleme süresi, ör. “7 gün”",
  min_adet: "Minimum sipariş adedi, ör. “50”",
  kdv: "KDV oranı, ör. “%20”",
  sirket: "Şirket ünvanı",
} as const;

export type PageVariableValues = {
  productionDays: number | null;
  expressDays: number | null;
  proofExpiryDays: number | null;
  minOrderQuantity: number | null;
  taxRate: number;
  companyName: string;
};

/**
 * {{degisken}} yerlerine ayar değerini yazar. Ayar girilmemişse cümle
 * bozulmasın diye genel bir ifade kullanılır; bilinmeyen değişken olduğu gibi
 * kalmaz, silinir.
 */
export function fillPageVariables(content: string, values: PageVariableValues): string {
  const map: Record<keyof typeof PAGE_VARIABLES, string> = {
    uretim_suresi: values.productionDays ? `${values.productionDays} iş günü` : "birkaç iş günü",
    ekspres_suresi: values.expressDays ? `${values.expressDays} iş günü` : "daha kısa sürede",
    onay_suresi: values.proofExpiryDays ? `${values.proofExpiryDays} gün` : "birkaç gün",
    min_adet: String(values.minOrderQuantity ?? 50),
    kdv: `%${values.taxRate}`,
    sirket: values.companyName,
  };
  return content.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_, name: string) =>
    name in map ? map[name as keyof typeof map] : "",
  );
}
