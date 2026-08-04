# Durum

Projede nerede olduğumuzun kaydı. Ürün kararları için [BRIEF.md](BRIEF.md),
kurulum ve mimari için [README.md](README.md).

**Son güncelleme:** 4 Ağustos 2026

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
| Ekran | Durum |
|---|---|
| Genel bakış | Açık sipariş / onay bekleyen / üretimde / yeni teklif sayaçları, boş fiyat uyarısı, son siparişler |
| **Fiyatlar** | Ürün başına adet kademeleri + seçenek fiyat farkları, canlı örnek toplam, toplu kaydet |
| Siparişler | Durum filtresi, sipariş no / firma / kişi araması |
| Sipariş detayı | Kalemler ve seçenek dökümü, tutar özeti, proof geçmişi, havale bildirimleri, durum zaman çizgisi, iç not |
| Ürünler & Seçenekler | Hangi ürün hangi seçeneği kullanıyor, kaç kademe tanımlı |
| Teklif talepleri | Liste |
| Müşteriler | Kurumsal/bireysel, cari işareti, indirim oranı, sipariş sayısı |
| Ayarlar | KDV, min adet, üretim süresi, proof süresi, kargo, havale, şirket bilgileri |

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
- `pnpm build` ve `tsc --noEmit` temiz, tarayıcı konsolu hatasız

---

## Kalanlar

### 1. Ürün konfigüratörü (en büyük parça)
- Solda form, sağda canlı önizleme
- Adım akışı: ürün tipi → genişlik & aksesuar → adet → dosya yükle →
  kart hizmeti → özet
- Adet kademesi atlandığında birim fiyatta turuncu flaş (`.tier-drop` hazır)
- Dosya yüklendiğinde ölçü/çözünürlük kontrolü; hata varsa uyarı + "tasarım
  hizmeti ekle" önerisi
- Yüklenen tasarımın ip şeridine maskelenmiş önizlemesi

### 2. Sepet ve ödeme
- Sepet ekranı ve sipariş özeti
- Adres seçimi / ekleme
- Mesafeli satış sözleşmesi onayı
- **Moka entegrasyonu** — hesap bilgileri gelince (`.env` alanları hazır)
- Havale/EFT akışı: sipariş ver → dekont bildir → muhasebe onayı

### 3. Baskı öncesi onay (proof) arayüzü
- Admin: onay görseli yükle, müşteriye gönder
- Müşteri: onayla / revizyon iste
- Onay gelmezse süre aşımı (ayarlardaki `proof_expiry_days`)

### 4. Müşteri paneli
- Sipariş detayı ve durum çizgisi
- **"Aynı siparişi tekrarla"** — kurumsal müşteri için en değerli buton
- Adres ve firma bilgisi yönetimi

### 5. Site içeriği
- Gerçek üretim fotoğrafları (Mustafa Bey'den gelecek)
- İndirilebilir şablon dosyaları + örnek tasarım galerisi
- Kademeli fiyat tablosu (fiyatlar girilince otomatik dolar)
- Nasıl çalışır bölümü, SSS, referans logoları
- Teklif formu

### 6. Yasal
- Mesafeli satış sözleşmesi
- KVKK aydınlatma metni
- İade ve iptal koşulları (kişiye özel üretimde cayma hakkı istisnası)
- Çerez bildirimi

### 7. Operasyon
- E-posta bildirimleri (sipariş alındı, onay bekliyor, kargoya verildi)
- E-fatura entegrasyonu (sağlayıcı seçilince)
- Domain + hosting, üretim ortamı deploy

---

## Bekleyen cevaplar

Tam liste [BRIEF.md](BRIEF.md) sonunda. Öncelikliler:

1. İp genişlikleri — hangileri satılacak?
2. Baskı tekniği: sublimasyon / serigrafi, müşteri seçebilecek mi?
3. Aksesuar listesi: hangileri standart, hangileri ücretli?
4. Yaka poşeti ölçüsü ve ücreti
5. Üretim süresi ve ekspres seçeneği
6. Kargo firması ve ücretlendirme
7. Şirket bilgileri (yasal metinler için zorunlu)

Bunlar gelmeden site fiyat göstermiyor ve teslim süresi vaat etmiyor —
eksik veriyle yanlış bilgi vermek yerine ilgili alan sessiz kalıyor.
