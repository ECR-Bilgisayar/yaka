# Yaka İpi — Proje Brief

Kurumsal yaka ipi (lanyard) üretim & online satış sitesi. Model: bidolubaski.com benzeri —
müşteri tasarım dosyasını yükler, konfigüre eder, öder; biz üretip teslim ederiz.

## Doğrulanmış gereksinimler (Mustafa Bey, 4.08.2026)

- **Ürün tipleri:** Tek kanca (90 cm boy), Çift kanca (92 cm boy) — *doğrulandı: cm*
  - İp genişliği ayrı bir seçenek (10 / 15 / 20 / 25 mm), boydan bağımsız
  - Ölçüler veritabanında milimetre saklanır (900 / 920 mm); gösterim birimi
    `src/lib/measure.ts` içinde ürün tipine göre belirlenir
- **Kart baskısı:** Ayrı ürün (yaka ipine ek seçenek değil). Şimdilik iki tür:
  - PVC Kart — 90 × 130 mm (9 × 13 cm)
  - Ofset Kart — 100 × 140 mm (10 × 14 cm)
  - Ofset kart seçilirse "yaka poşeti ister misiniz?" seçeneği çıkacak
- **Fiyatlandırma:** Tüm fiyatlar admin panelinden girilecek, kodda sabit fiyat yok.
  Tek/çift kanca ve tek/çift yüz baskı fiyatı etkiliyor.
- **Minimum sipariş:** 50 adet
- **Ödeme:** Moka entegrasyonu (Stripe değil)
- **Müşteri tipi:** Bireysel + kurumsal (beklenti ~%99 kurumsal)
- **Üyelik:** Kayıt sistemi olacak ve sitede vurgulanacak; hedef yaka ipi harici satışa da açık
- **Admin paneli:** Sipariş takibi zorunlu
- **İçerik:** Ölçü şablonu + örnek tasarım dosyası indirilebilir, örnek görseller yayınlanacak

## Teknoloji kararı

- Next.js 15 (App Router) + TypeScript + Tailwind
- PostgreSQL + Prisma
- Auth.js (NextAuth) — credentials + kurumsal hesap alanları
- Dosya yükleme: S3 uyumlu (R2 / MinIO) presigned upload
- Moka ödeme entegrasyonu: kendi API katmanımız
- Admin panel: custom (hazır panel yok)

## Görsel kimlik — "Atölye hassasiyeti"

Rakipler kalabalık ve indirim-bandı estetiğinde. Bizde 2 ürün var; site katalog değil,
tek işi çok iyi yapan bir atölye gibi durmalı. Güven + üretim hissi.

| Rol | Hex |
|---|---|
| Zemin (kırık beyaz / kağıt) | `#F7F5F1` |
| Ana koyu (petrol-lacivert) | `#1A2E35` |
| Vurgu / CTA (kiremit-turuncu) | `#E8542F` |
| Durum / başarı (adaçayı) | `#3E7C6F` |
| Çizgi / border (bej-gri) | `#D8D2C7` |

- **Tipografi:** Space Grotesk (başlıklar + ölçü/fiyat rakamları — tabular, teknik-spec estetiği),
  Inter (gövde metni ve form/UI — Türkçe karakter garantisi)
- **Layout:** 12 kolon, max 1200 px, bol beyaz alan, radius 6 px, gölgesiz kartlar + 1 px border,
  outline ikonlar (1.5 px stroke)

### Ana sayfa bölüm sırası

1. Hero — değer önerisi + "Tasarımını Yükle" CTA + "Şablonu İndir"; sağda gerçek üretim fotoğrafı
2. Ürün seçici — Tek Kanca (90 mm) / Çift Kanca (92 mm), teknik çizim + başlangıç fiyatı
3. Nasıl çalışır — Tasarla → Onayla → Üretelim → Teslim Al (proof onayı burada vurgulanır)
4. Kademeli fiyat tablosu — 50 / 100 / 250 / 500 / 1000+ (şeffaf fiyat B2B dönüşümünü artırır)
5. Şablon & örnek dosyalar — indirilebilir kartlar + örnek tasarım galerisi
6. Kurumsal blok — koyu zeminli bant: havale, e-fatura, cari çalışma + teklif formu
7. Referans logoları / üretim fotoğrafları
8. SSS + footer (KVKK, mesafeli satış, iletişim, WhatsApp)

### Konfigüratör UX (tek sayfa: solda form, sağda canlı önizleme)

Ürün tipi → genişlik & aksesuar → adet (kademe değişince birim fiyat canlı güncellenir) →
dosya yükle (anında ölçü/çözünürlük kontrolü; hata anında "tasarım hizmeti ekle" upsell) →
kart hizmeti (opsiyonel) → özet & sepet.

Sağ panelde tasarım, 90/92 mm oranlı şeride maskelenmiş canlı önizleme. Sitenin imza özelliği.

### Mikro-detaylar

- Fiyat kademesi atlandığında birim fiyatta turuncu flaş animasyonu
- Sipariş durumu çizgisi: Onay Bekliyor → Üretimde → Kargoda → Teslim (adaçayı dolar)
- Dosya yükleme alanının zemininde şablonun soluk teknik çizimi
- Üye panelinde **"Aynı siparişi tekrarla"** — kurumsal müşteri için en değerli buton
- 404 / boş sayfalarda düğümlenmiş yaka ipi illüstrasyonu

## Bekleyen cevaplar (Mustafa Bey)

Bunlar gelmeden fiyat motoru ve konfigüratör varyant listesi kesinleşmez.

### Öncelikli
1. İp genişlikleri (10/15/20/25 mm) — hangileri satılacak?
2. Baskı tekniği: sublimasyon / serigrafi — müşteri seçebilecek mi?
3. Aksesuarlar: kanca tipi, klips, yoyo, kartlık, emniyet klipsi, stoper — standart mı, ek ücret mi?
4. Yaka poşeti ölçüsü ve ücreti
5. Fiyat sitede açık mı, belirli adet üstü "teklif al" mı? (panelde kademe bazında ayarlanabiliyor)
6. Standart üretim süresi; ekspres seçenek?

*(Cevaplandı: ölçü birimi → cm; fiyatlandırma → panelden; kart → ayrı ürün,
PVC 9×13 / ofset 10×14; tek-çift kanca ve tek-çift yüz fiyatı etkiliyor;
ofset kartta yaka poşeti çapraz satışı.)*

### Sipariş akışı
9. Baskı öncesi dijital onay (proof) gönderilecek mi? Onay gelmezse kaç gün, sonra ne?
10. Hatalı dosyada akış: telefon mu, sistem üzerinden revizyon talebi mi?
11. Tasarım hizmetinde dahil revizyon sayısı
12. Baskı hatası bizdeyse yeniden üretim mi iade mi? Onay sonrası sorumluluk kimde?
13. Numune: var mı, ücretli mi, siparişte mahsup?

### Kargo
14. Anlaşmalı kargo; ücret sabit / adede göre / X TL üstü ücretsiz?
15. Yurt dışı? İstanbul içi elden teslim / kurye?

### Finans & kurumsal
16. Havale/EFT kabul edilecek mi ("sipariş ver → havale bildir")?
17. Cari / vadeli müşteri, özel fiyat, sonradan fatura?
18. E-fatura sağlayıcısı (Paraşüt / Logo / Bizim Hesap…), otomatik kesim?
19. Fiyatlar KDV dahil mi hariç mi gösterilecek?
20. Moka hesabı açık mı? Taksit sunulacak mı?

### Marka & yasal
21. Marka adı, logo, kurumsal renk — yoksa logo da bizden mi?
22. Domain alındı mı? Hosting tercihi?
23. Şirket ünvanı, adres, vergi no (mesafeli satış + KVKK metinleri için zorunlu);
    metinler avukattan mı, şablondan mı?
24. Gerçek üretim / referans fotoğrafları var mı?
25. Sitede WhatsApp destek hattı — hangi numara?
