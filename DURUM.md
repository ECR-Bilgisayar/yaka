# Durum

Projede nerede olduğumuzun kaydı. Ürün kararları için [BRIEF.md](BRIEF.md),
kurulum ve mimari için [README.md](README.md).

**Son güncelleme:** 5 Ağustos 2026

---

## Tamamlananlar

### Altyapı
- Next.js 16 (App Router) + TypeScript + Tailwind 4 kurulumu
- PostgreSQL + Prisma 7, `@prisma/adapter-pg` ile bağlantı
- Auth.js v5: e-posta/şifre girişi, JWT oturum, bcrypt hash
- Rol bazlı erişim koruması (`src/proxy.ts`) — `/yonetim` sadece ADMIN,
  `/hesabim` giriş yapmış kullanıcı
- S3 uyumlu depolama katmanı: presigned upload/download, dosya tipi ve boyut
  sınırları (`src/lib/storage.ts`) — *bucket bilgileri girilince aktif olur*
- Sipariş numarası üreteci (`YI-2026-0001`)

### Veri modeli (`prisma/schema.prisma`)
- Kullanıcı + kurumsal profil (ünvan, vergi dairesi/no, e-fatura etiketi)
- Adresler (fatura / teslimat)
- Ürün + esnek seçenek yapısı: `Option` / `OptionValue` / `ProductOption`
- Adet kademeli fiyat: `PriceTier`
- Yüklenen dosyalar: tasarım, proof, dekont, şablon, örnek
- Sepet ve sepet kalemleri
- Sipariş + kalemler + durum geçmişi (`OrderEvent`)
- Baskı öncesi onay döngüsü (`Proof`, versiyonlu)
- Ödeme (`Payment` — Moka alanları hazır) ve havale bildirimi
  (`BankTransferNotice`)
- Kargo (`Shipment`), teklif talepleri (`QuoteRequest`)
- İndirilebilir dosyalar (`DownloadableFile`) ve site ayarları (`Setting`)

### Fiyat motoru (`src/lib/pricing.ts`)
Kodda sabit fiyat yok — Mustafa Bey'in kararı gereği her şey panelden giriliyor.
- Birim fiyat = adet kademesi fiyatı + seçilen seçeneklerin adet başına farkı
- Sipariş başına sabit kalıp/kurulum bedeli ayrı toplanıyor
- Müşteriye özel indirim yüzdesi desteği (cari çalışılan kurumsal hesaplar)
- KDV en sonda, kargo dahil matrah üzerinden
- Tüm hesap kuruş cinsinden tam sayıyla (`src/lib/money.ts`) — kayan nokta
  hatası fiyat × adet çarpımında gözle görülür tutara dönüşüyordu

### Admin paneli (`/yonetim`)

Kural: **satışı ve siteyi etkileyen her veri panelden yönetilir**, kodda sabit
ürün/fiyat/metin yok.

| Ekran | Durum |
|---|---|
| Genel bakış | Açık sipariş / onay bekleyen / üretimde / yeni teklif sayaçları, boş fiyat uyarısı, son siparişler |
| **Fiyatlar** | Adet kademeleri (ekle/sil/düzenle) + seçenek fiyat farkları, canlı örnek toplam, toplu kaydet |
| **Ürünler** | Tam CRUD: ad, adres, tip, kanca, ölçü, min adet ve artış, açıklama, sıra, satışta/pasif, seçenek bağlama (zorunlu/opsiyonel) |
| **Seçenekler** | Grup ve değer CRUD: ip genişliği, baskı yüzü, baskı tekniği, aksesuar, yaka poşeti — hepsi eklenip çıkarılabilir |
| **İçerik** | SSS, yasal metinler (mesafeli satış / KVKK / iade / gizlilik), indirilebilir şablon ve örnek dosyalar (yükleme dahil) |
| Siparişler | Durum filtresi, sipariş no / firma / kişi araması |
| Sipariş detayı | Kalemler ve seçenek dökümü, tutar özeti, proof geçmişi, havale bildirimleri, durum zaman çizgisi, iç not |
| Teklif talepleri | Liste |
| **Müşteriler** | Cari işareti, özel indirim oranı, hesap tipi ve yönetici yetkisi düzenlenebilir |
| **Ayarlar** | KDV, min adet, üretim ve proof süreleri, kargo firması, **kargo ücret kademeleri**, **havale hesapları (IBAN)**, Moka açık/kapalı ve taksit, şirket ve iletişim bilgileri |

Son yöneticinin yetkisi kaldırılamıyor ve siparişi olan ürün silinemiyor —
panelden kendini kilitleme ya da sipariş geçmişini bozma ihtimali kapalı.

### Ürün konfigüratörü (`/urun/[slug]`)
- Solda seçenek formu, sağda canlı önizleme ve fiyat özeti
- Seçeneklerde adet başına fark rozeti (`+₺3,50` gibi)
- Adet kısayolları kademe sınırlarından üretiliyor; kademe değişince birim
  fiyatta turuncu flaş
- Bir üst kademeye çıkınca birim fiyatın yüzde kaç düşeceğini söyleyen teşvik
- Dosya yükleme: PDF / AI / EPS / PSD / PNG / JPG / TIFF, 100 MB'a kadar
- PNG ve JPEG'de piksel ölçüsü ve DPI dosya başlığından okunuyor; düşük
  çözünürlükte uyarı çıkıyor ama sipariş engellenmiyor
- Okunamayan tiplerde "üretim öncesi biz kontrol edeceğiz" deniyor — yanlışlıkla
  "hatalı" damgası vurulmuyor
- Canlı önizleme: yaka ipinde tasarım 90° çevrilip iki şeride uygulanıyor,
  şerit kalınlığı seçilen ip genişliğiyle değişiyor, tek/çift kanca farkı
  çizimde görünüyor; kartta doğru en-boy oranı ve yaka poşeti seçilirse poşet
- Fiyat girilmemiş ya da teklife ayrılmış kademede tutar gösterilmiyor, teklif
  formuna yönlendiriliyor

### Dosya depolama
S3 bilgileri girilene kadar yüklemeler proje içindeki `.data/uploads` klasörüne
yazılıyor; `.env` doldurulduğu anda aynı anahtarlarla S3'e geçiyor. Müşteri
tasarımları herkese açık değil — `/api/dosya` rotası sahibi ve yönetici dışında
403 döndürüyor.

### Site (müşteri tarafı)
- Ana sayfa: ürün kartları (fiyat girilmişse "birim ₺X'den", girilmemişse
  "Teklif alın"), nasıl çalışır, şablon indirmeleri, kurumsal bant, SSS
- Ürün sayfası: konfigüratör
- `/teklif`: teklif formu, panele düşüyor
- `/[slug]`: panelden yönetilen yasal metinler; içeriği boş sayfa yayınlanamıyor

### Sipariş durum akışı (`src/lib/order-status.ts`)
```
AWAITING_PAYMENT → PAYMENT_RECEIVED → PROOF_PENDING → PROOF_SENT
   → (REVISION_REQUESTED ⇄ PROOF_SENT) → PROOF_APPROVED
   → IN_PRODUCTION → SHIPPED → DELIVERED
```
`ON_HOLD` ve `CANCELLED` akışın dışında. Geçişler `NEXT_STATUSES` ile sınırlı —
yanlış sıradaki geçiş üretimi karıştırır. Her geçiş `OrderEvent` olarak
kaydediliyor; `isPublic` ile müşteriye görünüp görünmeyeceği seçiliyor.

### Tasarım dili
"Atölye hassasiyeti" konsepti (`src/app/globals.css`):
- Kırık beyaz zemin `#F7F5F1`, koyu petrol `#1A2E35`, kiremit-turuncu CTA
  `#E8542F`, adaçayı durum rengi `#3E7C6F`, bej çizgi `#D8D2C7`
- Space Grotesk (başlık + ölçü/fiyat, tabular rakam) + Inter (metin/form)
- Gölgesiz, 1 px çizgili paneller; radius 6 px
- `.spec` sınıfı: ölçü ve tutarlar hizalı rakamla

### Ölçü birimi
Veritabanında her ölçü **milimetre** saklanıyor; gösterim birimi ürün tipine
göre `src/lib/measure.ts` içinde belirleniyor:
- Yaka ipi → boy santimetre (tek kanca 900 mm = **90 cm**, çift kanca 920 mm = **92 cm**)
- Kart → milimetre (PVC 90 × 130 mm, ofset 100 × 140 mm)

İp genişliği boydan bağımsız bir seçenek (10 / 15 / 20 / 25 mm).

### Doğrulanan
- Admin girişi çalışıyor
- Fiyat panelinde tutar girip kaydettim, veritabanına doğru yazıldı
- Fiyat girilince "teklife yönlendir" işaretinin otomatik kalktığı doğrulandı
  (ilk halinde kalıyordu; tutar girilse bile fiyat sitede görünmeyecekti — düzeltildi)
- Ana sayfada yaka ipleri cm, kartlar mm gösteriyor
- Konfigüratörde 50 adet × ₺28,50 → KDV ₺285,00 → toplam ₺1.710,00 hesabı doğru;
  101 adete çıkınca kademe ₺24,00'e düşüp toplam ₺2.908,80 oluyor
- Tasarım dosyası yüklendi: 900 × 20 px PNG ölçüsü başlıktan okundu, dosya diske
  yazıldı, önizlemede iki şeride de uygulandı (ilk denemede SVG dönüşümündeki
  fazladan yansıtma yüzünden görünmüyordu — düzeltildi)
- İp genişliği 25 mm seçilince önizlemedeki şerit kalınlaşıyor
- Ofset kartta yaka poşeti seçeneği çıkıyor, PVC kartta çıkmıyor
- Fiyatı olmayan üründe konfigüratör tutar göstermeyip teklif formuna yönlendiriyor
- `pnpm build` ve `tsc --noEmit` temiz, tarayıcı konsolu hatasız

> Doğrulama sırasında girilen örnek fiyatlar sonradan **temizlendi**. Şu an hiçbir
> kademede fiyat yok; site bilinçli olarak "Teklif alın" gösteriyor. Gerçek
> fiyatlar panelden girilecek.

---

## Kalanlar

### 1. Sepet ve ödeme
- Sepet ekranı ve sipariş özeti
- Adres seçimi / ekleme
- Mesafeli satış sözleşmesi onayı
- **Moka entegrasyonu** — hesap bilgileri gelince (`.env` alanları hazır)
- Havale/EFT akışı: sipariş ver → dekont bildir → muhasebe onayı

### 2. Baskı öncesi onay (proof) arayüzü
- Admin: onay görseli yükle, müşteriye gönder
- Müşteri: onayla / revizyon iste
- Onay gelmezse süre aşımı (ayarlardaki `proof_expiry_days`)

### 3. Müşteri paneli
- Sipariş detayı ve durum çizgisi
- **"Aynı siparişi tekrarla"** — kurumsal müşteri için en değerli buton
- Adres ve firma bilgisi yönetimi

### 4. Site içeriği (panel hazır, içerik bekleniyor)
- Gerçek üretim fotoğrafları — panele ürün görseli yükleme ekranı eklenecek
- Şablon ve örnek dosyalar: panelden yüklenebiliyor, dosyaların kendisi bekleniyor
- Kademeli fiyat tablosu (fiyatlar girilince otomatik dolar)
- Referans logoları

### 5. Yasal
Sayfa taslakları panelde hazır (mesafeli satış, KVKK, iade, gizlilik);
metinler girilip yayına alınacak. Çerez bildirimi henüz yok.

### 6. Operasyon
- E-posta bildirimleri (sipariş alındı, onay bekliyor, kargoya verildi)
- E-fatura entegrasyonu (sağlayıcı seçilince)
- S3/R2 bucket bilgileri (`.env`) — girilene kadar yüklemeler yerel diskte
- Domain + hosting, üretim ortamı deploy

---

## Bekleyen cevaplar

Artık bunların **hiçbiri kod değişikliği gerektirmiyor** — hepsi panelden
giriliyor. Cevap geldiğinde yapılacak iş sadece veri girişi:

| Konu | Nereden girilir |
|---|---|
| Adet kademeleri ve birim fiyatlar | Yönetim › Fiyatlar |
| Tek/çift kanca, tek/çift yüz fiyat farkı | Yönetim › Fiyatlar (seçenek farkları) |
| Hangi ip genişlikleri satılacak | Yönetim › Seçenekler › İp Genişliği |
| Sublimasyon / serigrafi | Yönetim › Seçenekler › Baskı Tekniği |
| Aksesuar listesi ve ücretleri | Yönetim › Seçenekler › Aksesuar |
| Yaka poşeti ücreti | Yönetim › Seçenekler › Yaka Poşeti |
| Üretim süresi, ekspres, revizyon hakkı | Yönetim › Ayarlar |
| Kargo firması ve ücret kademeleri | Yönetim › Ayarlar |
| Havale hesapları (IBAN) | Yönetim › Ayarlar |
| Şirket ünvanı, vergi, adres, WhatsApp | Yönetim › Ayarlar |
| Yasal metinler | Yönetim › İçerik › Yasal Metinler |
| SSS | Yönetim › İçerik › Sık Sorulan Sorular |
| Şablon ve örnek dosyalar | Yönetim › İçerik › Şablon & Örnek Dosyalar |
| Yeni ürün / ölçü değişikliği | Yönetim › Ürünler |

Veri girilene kadar site o alanı **hiç göstermiyor**: fiyat yoksa "Teklif alın",
üretim süresi yoksa teslim vaadi yok, yasal metin boşsa sayfa yayınlanmıyor.
Eksik veriyle yanlış bilgi vermektense sessiz kalmak doğru.
