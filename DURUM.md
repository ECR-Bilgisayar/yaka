# Durum

Projede nerede olduğumuzun kaydı. Ürün kararları için [BRIEF.md](BRIEF.md),
kurulum ve mimari için [README.md](README.md), yayın adımları için
[YAYIN.md](YAYIN.md).

**Son güncelleme:** 7 Aralık 2026

---

## Yayına almak için (Emre)

### 1. Kod

Çalışma, her biri bir öncekinin üstüne kurulu dallar halinde ilerledi. En son
dal hepsini içerir; `main`'e tek seferde alınabilir:

```
claude/faz1-marka-seo-eposta → claude/faz2-siparis-akisi → claude/faz2b-teklif-gorsel
→ claude/faz3-seo-sayfalari → claude/teklif-siparis → claude/onay-hatirlatma
→ claude/onay-ikinci-hatirlatma → claude/onay-hatirlatma-ayar
→ claude/ana-sayfa-revizyon → claude/durum-lint
→ claude/mesafeli-satis-onayi → claude/mesafeli-satis-bireysel (geri alındı)
→ claude/kurumsal-fatura → claude/istek-siniri → claude/hesap-bilgileri
→ claude/testler → claude/raporlar → claude/sepet-hatirlatma-kaydi
→ claude/sozlesme-arsivi → claude/kvkk-hesap → claude/e2e-testler
→ claude/fatura-yukleme → claude/moka-altyapi → claude/panel-ayarlari   (en güncel)
```

Yeni paket eklendi (`nodemailer`): yayın ortamında `pnpm install`.

### 2. Veritabanı — `sql/` klasörü, bu sırayla

> **7 Aralık 2026: hepsi üretim veritabanına (Neon) uygulandı.** Tablo
> değişiklikleri zaten migration'larla gelmişti; ayar satırları, 5 taslak açılış
> sayfası ve "Üretim süresi" seçeneği eklendi. Yeni kurulumda gerekirse aynı
> sırayla tekrar çalıştırılabilir (Neon › SQL Editor ya da `psql`).

| Dosya | Ne yapar |
|---|---|
| `2026-12-07_faz1.sql` | İletişim / bildirim ayarları, çerez politikası sayfası taslağı |
| `2026-12-07_faz3_acilis_sayfalari.sql` | `LandingPage` tablosu + 5 taslak açılış sayfası |
| `2026-12-07_faz3_analitik.sql` | GA4 / Google Ads ayar alanları |
| `2026-12-07_faz3_sepet_hatirlatma.sql` | Sepet hatırlatma kolonları + ayarları |
| `2026-12-07_onay_hatirlatma.sql` | `Proof.reminderSentAt` |
| `2026-12-07_onay_hatirlatma_ayari.sql` | İkinci onay hatırlatması aralık ayarı |
| `2026-12-07_onay_ikinci_hatirlatma.sql` | `Proof.reminderCount` (yukarıdakinden sonra) |
| `2026-12-07_teklif_siparis.sql` | `QuoteRequest.orderId` (teklif ↔ sipariş) |
| `2026-12-07_z_mesafeli_satis_onayi.sql` | Siparişte sözleşme onayı (tarih + sürüm); eski siparişleri onaylı sayar |
| `2026-12-07_z2_istek_siniri.sql` | `RateLimit` tablosu (istek sınırlama sayaçları) |
| `2026-12-07_z3_sepet_hatirlatma_kaydi.sql` | `CartReminder` tablosu (gönderilen sepet hatırlatmaları ve sonuçları) |
| `2026-12-07_z4_sozlesme_arsivi.sql` | `TermsSnapshot` tablosu + `Order.termsSnapshotId` (onaylanan sözleşme metninin arşivi) |
| `2026-12-07_z5_hesap_kapatma.sql` | `User.deletedAt` (KVKK hesap kapatma) |
| `2026-12-07_z6_fatura.sql` | `Invoice` tablosu + dosya türü `INVOICE` (DIA'dan kesilen faturaların yüklenmesi) |
| `2026-12-07_z7_panel_ayarlari.sql` | Sepet hatırlatmasını açar, üretim süresi 5 iş günü, fuar sayfası metni, "Üretim süresi" seçeneği (ekspres kapalı) |
| `2026-12-08_z8_bilgi_sayfalari.sql` | Bilgi sayfaları: sayfa grubu/sırası/menü alanları + 6 taslak sayfa ve 12 taslak SSS (`2026-12-07_z7`'den sonra) |

- Hepsi tekrar çalıştırılabilir; var olan veriye dokunmaz.
- Tablo/kolon değişiklikleri `prisma/migrations/` altında da var ve
  `pnpm build:deploy` ile otomatik uygulanır. Migration'lar `IF NOT EXISTS`
  ile yazıldı: SQL elle çalıştırılmış olsa da deploy hata vermez.
- **Ayar satırları ve açılış sayfası taslakları yalnızca bu SQL dosyalarında
  (ve `pnpm db:seed`'de) var**; migration bunları eklemez. Çalıştırılmazsa ilgili
  alanlar panelde görünmez (sistem varsayılanlarla çalışmaya devam eder).

### 3. Ortam değişkenleri (yeni olanlar)

| Değişken | Not |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://logoluyakaipi.com` — sitemap, e-posta bağlantıları |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` | Boşsa `SENDGRID_API_KEY` ile SendGrid SMTP'si kullanılır; ikisi de boşsa e-posta gitmez, sadece loglanır |
| `SENDGRID_API_KEY`, `SENDGRID_FROM_EMAIL`, `SENDGRID_FROM_NAME` | Vercel'de zaten tanımlı; `MAIL_FROM` boşsa gönderen buradan kurulur |
| `MAIL_FROM` | Alan adında SPF/DKIM kaydı olan adres |
| `MAIL_ADMIN_TO` | İsteğe bağlı; panelde bildirim adresi boşsa |
| `PAYMENT_PROVIDER` | Tanımlamayın (varsayılan `moka`). `""` kartla ödemeyi tamamen kapatır |
| `MOKA_DEALER_CODE`, `MOKA_USERNAME`, `MOKA_PASSWORD` | Moka Ortak Ödeme Sayfası bilgileri; girilip panelde "Kredi kartı (Moka)" açılınca kartla ödeme görünür. Canlı ödemeyle henüz denenmedi |
| `CRON_SECRET` | Günlük görev (`/api/cron/gunluk`) için; boşsa görev çalışmaz |
| `S3_PUBLIC_BASE_URL` | **Boş bırakın** (bucket private; doluysa ürün görselleri açılmaz) |

Supabase bucket'ında tarayıcıdan `PUT`'a izin veren CORS ayarı gerekli — büyük
tasarım dosyaları doğrudan depoya yükleniyor. Ayrıntı: YAYIN.md.

### 4. Panelden girilecekler

- **Fiyatlar** — kademeler ve seçenek farkları (girilene kadar site "Teklif alın" der,
  ana sayfadaki fiyat bölümü görünmez)
- **Ayarlar** — şirket bilgileri (ünvan, vergi dairesi/no, adres — sözleşme
  belgesinde satıcı olarak görünür; boşsa yalnızca marka adı yazar), iletişim e-postası/telefonu, bildirim e-postası,
  havale hesapları, kargo firması ve ücretleri, üretim süresi, GA4 kimliği,
  sepet hatırlatma (varsayılan kapalı)
- **İçerik › Sayfalar** — 6 bilgi sayfası taslak geliyor (Hakkımızda, İletişim,
  Nasıl Sipariş Verilir, Tasarım Rehberi, Kargo ve Teslimat, Sıkça Sorulan Sorular):
  okuyup "Yayında" işaretleyin. **Hakkımızda'ya** kuruluş yılı, üretim yeri,
  referanslar gibi bilgileri ekleyin (metinde uydurma bilgi yok). Yasal metinler:
  mesafeli satış, KVKK, iade, gizlilik, çerez politikası
- **İçerik › SSS** — 12 taslak soru (Sipariş, Tasarım, Ödeme ve fatura, Kargo):
  okuyup yayına alın; ana sayfada ve SSS sayfasında görünür
- **Açılış Sayfaları** — 5 taslak sayfanın metnini okuyup "Yayında" işaretleyin
- **Ürünler** — gerçek üretim fotoğrafları
- Sitenin kendi logosu gelince `public/site-logo.png` (gelene kadar yazı logosu)

---

## Neler hazır

### Marka ve SEO
- "Logolu Yaka İpi" markası; ECR logosu footer'da işletmeci imzası olarak
- `sitemap.xml`, `robots.txt`, canonical, Open Graph; Organization, Product,
  FAQPage, BreadcrumbList yapılandırılmış verisi
- **Açılış sayfaları** (`/yaka-ipi-fiyatlari` gibi) panelden yönetiliyor; fiyat
  tablosu, ürünler ve minimum adet canlı veriden. Düzenleyicide Google sonuç
  önizlemesi ve karakter sayacı
- Ana sayfa H1'i anahtar kelimeyi taşıyor; ana sayfada canlı **fiyat bölümü**
- 404 sayfası ("Bu ip düğüm olmuş")

### Hesap ve e-posta
- Kayıt, giriş, **şifremi unuttum** (60 dk tek kullanımlık bağlantı)
- **Hesabım › Hesap bilgileri:** ad, telefon, hesap tipi (bireysel ↔ kurumsal),
  firma ünvanı / vergi dairesi / vergi-TC no / e-Fatura; şifre değiştirme
  (mevcut şifreyle, deneme sınırlı, değişince bildirim e-postası). Firma
  bilgileri yeni siparişlerde kullanılır; geçmiş siparişlerin fatura bilgisi değişmez
- SMTP ile e-postalar: hoş geldin, sipariş alındı (müşteri + yönetici), durum
  değişikliği, havale bildirimi/red, baskı onay görseli, onay/revizyon (yöneticiye),
  kargo (takip bilgisiyle), teklif talebi (iki tarafa), teklif e-postası
- E-postalar sayfa yanıtından sonra gönderilir; SMTP yavaş/kapalıysa akış durmaz

### Sipariş akışı — baştan sona site içinde
```
Sepet → Sipariş (havale) → Havale bildirimi (+dekont) → Yönetici onayı
→ Onay görseli (sürümlü) → Müşteri onay / revizyon → Üretim → Kargo (takip no)
```
- Tutarlar her zaman sunucuda kuruş cinsinden yeniden hesaplanır
- Durum geçişleri tek yerde (`src/lib/order-workflow.ts`); "Onay görseli
  gönderildi" ve "Kargoda" elle menüde yok, kendi bölümlerinden yapılır
- Genel Bakış'ta **Sıradaki işler**: bizden adım bekleyen siparişler

### Teklifler
- Durum sekmeleri, arama, iç not, WhatsApp/telefon/e-posta bağlantıları
- Panelden **teklif e-postası** (şablonlu; gönderilen metin nota kaydedilir)
- **Teklifi siparişe çevir**: kalemler, seçenekler, pazarlıklı fiyat, kargo,
  adres. Talep eden kayıtlı değilse hesap açılır, 7 gün geçerli "şifreni belirle"
  bağlantısı gider. Teklif siparişe bağlanır, iki kez çevrilemez
- **Mesafeli satış onayı:** tekliften açılan siparişte müşteri sipariş sayfasında
  sözleşmeyi onaylar; onay olmadan havale bildirimi ve baskı onayı yapılamaz
  (sunucu da reddeder). Sitedeki siparişlerde onay ödeme adımında verilir.
  Her iki durumda onay tarihi ve sözleşme sürümü siparişe yazılır
- **Fatura (DIA'dan):** faturalar muhasebe programında kesilir, e-fatura
  entegrasyonu yok. Sipariş detayındaki "Fatura" panelinden PDF (ya da XML)
  yüklenir, fatura no ve tarihi girilir; istenirse müşteriye dosya ekli e-posta
  gider. Bir siparişe birden fazla fatura eklenebilir (ör. iade faturası),
  yanlış yüklenen kaldırılabilir. Müşteri sipariş sayfasındaki "Fatura"
  bölümünden indirir; dosyayı yalnızca siparişin sahibi ve yönetici açabilir.
  Genel bakışta "ödemesi alınan N siparişin faturası yüklenmedi" uyarısı,
  sipariş listesinde "Faturası yüklenmemiş" filtresi var
- **Kartla ödeme (altyapı):** müşteri sipariş sayfasında "Kartla öde"ye basar,
  ödeme sağlayıcısının 3D sayfasına gider (kart bilgisi sitede girilmez),
  dönüşte sipariş "ödeme alındı"ya geçer, müşteriye ve yöneticiye e-posta gider.
  Havale seçeneği yanında durur; hangi yolla ödendiyse siparişe o yazılır.
  Güvenlik: dönüş sağlayıcıda doğrulanmadan sipariş ödenmiş sayılmaz; aynı dönüş
  iki kez gelse de sipariş bir kez geçer; tahsil edilen tutar sipariş tutarından
  farklıysa sipariş geçmez, yöneticiye "kontrol gerektiriyor" e-postası gider ve
  müşteriye ikinci ödeme yolu kapanır; havale bildirimi incelenirken kartla
  ödeme açılmaz. Her deneme sipariş detayında "Ödeme kayıtları"nda görünür.
  Test sağlayıcısıyla (`PAYMENT_PROVIDER=test`, yalnızca geliştirmede) uçtan uca
  test ediliyor.
  **Moka için kalan:** `src/lib/payments/moka.ts` — `start` ve `verifyCallback`
  Moka'nın resmi dokümanına göre doldurulup `IMPLEMENTED = true` yapılacak
  (kimlik doğrulama/CheckKey, adresler ve istek yardımcısı hazır). Önce Moka'ya
  hesapta **Ortak Ödeme Sayfası** olup olmadığı sorulmalı: varsa kart bilgisi
  hiç sitemize gelmez; yoksa 3D doğrudan ödeme için sitede kart formu gerekir.
  Dokümandan teyit edilecekler dosyanın başında listeli
- **KVKK — Hesap bilgileri › Verileriniz:** "Verilerimi indir" hesap, firma,
  adres, sepet, sipariş (müşteriye görünen geçmişiyle), teklif talebi ve yüklenen
  dosya listesini JSON olarak verir. "Hesabımı kapat" şifre + onayla: ad,
  telefon, adres, firma, sepet ve siparişe bağlı olmayan dosyalar silinir;
  e-posta anonimleşir, giriş kapanır, diğer cihazlardaki oturumlar da hemen düşer;
  siparişe dönmemiş teklif taleplerinden iletişim bilgisi ve mesaj silinir.
  Siparişler (fatura/teslimat bilgileriyle) yasal saklama için kalır. Devam eden
  siparişi olan hesap kapatılamaz. Müşteriye ve yöneticiye e-posta gider
  (yöneticiye: kişinin başka sistemlerdeki kayıtlarını da silin hatırlatması).
  Müşteriler listesinde "kapatıldı" etiketiyle görünür, düzenlenemez. Aynı
  e-postayla yeniden kayıt olunabilir. Yönetici hesabı bu yolla kapatılamaz
- **Sözleşme arşivi:** onay anında sözleşme metni ve satıcı bilgileri (Ayarlar ›
  şirket ünvanı, vergi, adres, iletişim) olduğu gibi saklanır; panelden metin
  değişse de eski siparişin onayladığı metin kalır. Siparişe özel belge (taraflar,
  ürünler ve bedel, teslimat/fatura, metin) müşteriye HTML ek olarak e-postayla
  gider — sitedeki siparişte sipariş e-postasında, tekliften açılanda onaydan
  hemen sonra. Müşteri sipariş sayfasından ("Onayladığım sözleşme"), yönetici
  sipariş detayından açar; yazdırılabilir. Arşivden önce onaylanan siparişlerde
  belge, metnin saklanmadığını ve onaylanan sürümü belirtir
- **Kurumsal fatura bilgileri:** tekliften açılan siparişte kurumsal müşteri aynı
  adımda firma ünvanı, vergi dairesi, vergi/TC no, fatura adresi (ve e-Fatura)
  girer; siparişe dondurulur, firma profiline kaydedilir. Girilmeden ödeme ve
  baskı onayı açılmaz. Kural: `src/lib/order-requirements.ts`

### Hatırlatmalar — günlük görev (`/api/cron/gunluk`, her gün 10:00 TSİ)
- **Baskı onayı:** son gün geçince müşteriye 1. hatırlatma; panelde ayarlanan gün
  kadar sonra (varsayılan 2, 0 = gönderme) son hatırlatma. Yöneticiye günlük liste
- **Terk edilen sepet:** panelden açılırsa; tek hatırlatma, ret bağlantılı
  (List-Unsubscribe dahil), varsayılan kapalı. Her gönderim `CartReminder`
  olarak kaydedilir (sepet tutarı, e-postadaki bağlantıyla dönüş, sonraki 7 gün
  içinde verilen sipariş); sonuçları Raporlar ekranında

### Ürün, içerik, dosya
- Ürün görselleri (yükle / sırala / açıklama); ürün sayfasında galeri, kartta kapak;
  fotoğrafı olmayan karta gerektiğinde ürünün teknik çizimi
- Dosyalar tarayıcıdan **doğrudan S3'e** (100 MB'a kadar, ilerleme yüzdesi);
  olmazsa sunucu üzerinden yüklemeye düşer. S3 yoksa yerel disk

### Bilgi sayfaları
- Sayfalar panelden yazılır (İçerik › Sayfalar). Her sayfanın grubu (Kurumsal /
  Yardım / Yasal), sırası, "üst menüde göster" seçeneği ve arama açıklaması var.
  Alt bilgi üç sütun; üst menü: Ürünler + menüde işaretli sayfalar (dar ekranda
  açılır menü; "Kayıt ol" ve yöneticinin "Yönetim" bağlantısı orada)
- Yazım: `## başlık`, `- madde`, `**kalın**`, `[metin](/adres)`, görsel ("Görsel
  ekle" düğmesi). Canlı bölümler tek satırda `[[olculer]]`, `[[sablonlar]]`,
  `[[urunler]]`, `[[kargo]]`, `[[sss]]`, `[[iletisim]]`; cümle içinde
  `{{uretim_suresi}}`, `{{min_adet}}` gibi değerler. Bunlar panel ayarlarından
  gelir: süre, ölçü, kargo ücreti değişince sayfalar kendiliğinden güncellenir.
  Kılavuz düzenleyicinin altında
- SSS bloğu olan sayfada Google için soru-cevap verisi (FAQPage); yardım ve
  kurumsal sayfalar site haritasında daha yüksek öncelikle
- Ürün sayfasının tasarım bölümünde "Tasarım rehberi", sepette "Nasıl sipariş
  verilir?" bağlantısı. Sitenin kendi adresleri (sepet, teklif…) sayfa adresi
  olarak kullanılamaz

### Güvenlik: istek sınırı ve bot koruması
| İşlem | Sınır |
|---|---|
| Giriş | IP başına 20 / 15 dk; **e-posta başına 8 / 15 dk** (IP değiştirerek denemeye karşı) |
| Kayıt | IP başına 5 / saat |
| Şifremi unuttum · şifre yenileme | IP başına 5 · 10 / 15 dk (+ adres başına 5 dk bekleme) |
| Teklif formu | IP başına 5 / saat |
| Dosya yükleme | Müşteri başına 60 / saat (yöneticiler muaf) |

- Giriş sınırı Auth.js'in içinde: giriş adresine doğrudan gelen istek de takılır
- Kayıt, teklif ve şifremi unuttum formlarında görünmez bot tuzağı (gizli alan +
  2 sn'den hızlı gönderim). Bota başarılı yanıt verilir, hiçbir şey kaydedilmez
- Sayaçlar PostgreSQL'de (sunucusuz ortamda tüm örnekler ortak sayar); IP ve
  e-posta açık değil, özet olarak saklanır; günlük görev eskileri siler.
  Sayaç tablosuna erişilemezse kimse engellenmez (loglanır)
- Sınırlar `src/lib/rate-limit.ts` → `RATE_RULES`

### Analitik ve çerez
- GA4 / Google Ads kimliği panelden; etiket yalnızca çerez onayıyla yüklenir
- Olaylar: `view_item`, `add_to_cart`, `begin_checkout`, `purchase`,
  `generate_lead`, `sign_up`
- Çerez bandı; footer'da "Çerez tercihleri"; rıza geri alınınca Google çerezleri silinir

### Yönetim paneli
| Ekran | Öne çıkanlar |
|---|---|
| Genel bakış | Sayaçlar, sıradaki işler, boş fiyat uyarısı |
| Siparişler / detay | Havale onayı, onay görseli gönderme, kargo, teslimat adresi, durum geçmişi |
| Raporlar | Satış, ürün, müşteri, teklif dönüşümü ve operasyon özetleri; CSV dışa aktarma (yeni, aşağıda) |
| Fiyatlar, Ürünler, Seçenekler | Kademe ve seçenek fiyatları, ürün görselleri |
| İçerik | SSS, yasal metinler, şablon dosyaları |
| Açılış Sayfaları | SEO sayfaları (yeni) |
| Teklif Talepleri | Durum, not, teklif e-postası, siparişe çevirme |
| Müşteriler | Arama, cari, özel indirim, yetki |
| Ayarlar | KDV, üretim/onay süreleri, kargo, havale hesapları, iletişim, bildirimler, analitik, sepet hatırlatma |

### Raporlar (`/yonetim/raporlar`)

Veritabanı değişikliği yok; mevcut sipariş, teklif ve durum geçmişinden hesaplanır.

- **Dönem:** bu ay, geçen ay, son 30/90 gün, bu yıl, geçen yıl ya da iki tarih
  arası. Günler Türkiye saatine göre bölünür. Her dönem bir öncekiyle
  karşılaştırılır (bu ay ↔ geçen ayın aynı günleri, bu yıl ↔ geçen yılın aynı
  günleri).
- **Satış nedir:** ödemesi alınmış, iptal/iade edilmemiş sipariş; ödemenin
  alındığı güne yazılır. Ödeme bekleyen ve iptal edilen siparişler ayrıca
  gösterilir.
- **Ekranda:** satış (KDV dahil / hariç), sipariş sayısı, ortalama sipariş;
  günlük ya da aylık satış grafiği (tablo görünümüyle); ürün bazında adet ve
  tutar; müşteri tipi, ödeme yöntemi, sipariş kaynağı (site / teklif); en çok
  alan 10 müşteri, ilk kez / tekrar alan üye; teklif dönüşüm oranı; ödemeden
  teslime ortanca süre, hedef tarihte kargoya verilme oranı, baskı onayı süresi ve
  revizyon oranı.
- **Excel'e aktar:** dönemdeki satışlar sipariş başına bir satır (CSV; Türkçe
  Excel'de doğrudan açılır).
- Bu iş sırasında düzeltilen: "beklemede"den tekrar "ödeme alındı"ya geçen
  siparişin ödeme tarihi yeniden yazılıyordu; artık ilk ödeme tarihi korunur.
- **Sepet hatırlatma:** dönemde gönderilen hatırlatmalar, hatırlatılan sepet
  tutarı, e-postadaki bağlantıyla sepetine dönen, 7 gün içinde siparişe dönen ve
  ödemesi alınan satış. Dönüş yalnızca müşteri kendi hesabıyla açtığında
  sayılır (kurumsal e-posta tarayıcıları bağlantıları önceden açar). Müşteri
  hatırlatma olmadan da dönebilirdi; rakam üst sınırdır. Kayıt bu özellikle
  başlar — öncesi için veri yok.
- **Ölçülemeyen:** trafik/dönüşüm (Google Analytics'te).

---

### BRIEF cevapları nereye girilir (kod gerekmez)

| Soru | Panelde |
|---|---|
| İp genişlikleri, baskı tekniği, aksesuarlar, yaka poşeti | Seçenekler — değeri aç/kapat, adet başına fark ya da sabit ücret |
| Fiyat açık mı / teklif | Fiyatlar (kademe bazında "teklif"), Ayarlar › Teklif eşiği (bu adedin üstü teklif formuna) |
| KDV dahil / hariç gösterim | Ayarlar › "Fiyatlar KDV dahil gösterilsin" (fiyat tablosu ve ürün sayfası; sepette KDV ayrı satır) |
| Üretim süresi | Ayarlar › Standart üretim süresi (5 iş günü girildi). Baskı onayıyla siparişe tahmini kargoya veriliş tarihi yazılır; müşteri ve panel görür; Raporlar "zamanında kargo"yu buna göre ölçer |
| Ekspres üretim | Seçenekler › Üretim süresi › Ekspres: ücretini girip açın; Ayarlar › Ekspres üretim süresi. Kapalıyken ürün sayfasında görünmez |
| Onay (proof) zorunlu mu, süresi | Ayarlar › Üretim & onay. Zorunlu değilse ödemesi alınan sipariş doğrudan "Üretimde"ye alınabilir |
| Tasarım hizmeti, dahil revizyon | Ürünler › Yeni ürün (tür: Hizmet); Ayarlar › Dahil revizyon — tasarım hizmeti içeren siparişte müşteriye "N revizyon dahil, kullanılan" gösterilir |
| Numune | Ürünler › Yeni ürün (tür: Hizmet, ör. "Numune", minimum adet 1). Siparişte mahsup, teklifi siparişe çevirirken fiyatla yapılır |
| Kargo ücreti, elden teslim | Ayarlar › Kargo ücretleri (ara toplama ve ile göre); Kargo açıklaması sepet ve ödeme sayfasında görünür |
| Havale / kart | Ayarlar › Ödeme. Kart: Moka entegrasyonu bitince "Kredi kartı (Moka) açık" işaretlenir |
| WhatsApp, şirket bilgileri | Ayarlar › Şirket & iletişim |

Sepet hatırlatması açıldı (kurumsal ve bireysel üyeler; her e-postada ret
bağlantısı). Fuar açılış sayfası: üretim bir hafta (5 iş günü), "etkinlikten
en az iki hafta önce sipariş verin" önerisi korundu, metin somutlaştırıldı.

---

## Sipariş durum akışı (`src/lib/order-status.ts`)

```
AWAITING_PAYMENT → PAYMENT_RECEIVED → PROOF_PENDING → PROOF_SENT
   → (REVISION_REQUESTED ⇄ PROOF_SENT) → PROOF_APPROVED
   → IN_PRODUCTION → SHIPPED → DELIVERED
```

`ON_HOLD` ve `CANCELLED` akışın dışında. Her geçiş `OrderEvent` olarak kaydedilir;
`isPublic` ile müşteriye görünüp görünmeyeceği (ve e-posta gidip gitmeyeceği) seçilir.

---

## Kalanlar ve bekleyen kararlar

| Konu | Bekleyen |
|---|---|
| Online ödeme (Moka) | Altyapı hazır; `src/lib/payments/moka.ts` Moka dokümanına göre tamamlanacak (aşağıda) |
| BRIEF'teki açık sorular | Cevaplar panelden girilir — aşağıdaki "BRIEF cevapları nereye girilir" |
| 3D yaka ipi (`THREE.Clock` uyarısı) | Kütüphanenin (@react-three/fiber) kendi uyarısı, zararsız; v10 kararlı sürümü çıkınca güncellenecek |

---

## Teknik notlar

- **Doğrulama:** her iş yerel PostgreSQL + sahte SMTP alıcısı + Playwright ile
  uçtan uca denendi; `pnpm build`, `pnpm typecheck` ve `pnpm lint` hatasız.
- **Otomatik testler:** `pnpm test` (Node'un yerleşik test koşucusu, ek paket
  yok). 65 test: para/KDV hesabı, fiyat kademeleri ve opsiyon/kurulum
  ücretleri, sipariş durum geçişleri, onay/fatura kuralları, açılış sayfaları,
  bot tuzağı, görsel boyut okuma, rapor hesapları (dönem, Türkiye saati, dağılımlar, teslim/onay süreleri, CSV), sözleşme belgesi ve arşiv anahtarı. `src/lib/rate-limit.db.test.ts` gerçek
  veritabanı ister; `DATABASE_URL` yoksa atlanır.
- **Uçtan uca testler:** `pnpm test:e2e` (Playwright, `e2e/` klasörü). Ayrı bir
  test veritabanı ister (`E2E_DATABASE_URL`, adında "test" geçmeli; her
  çalıştırmada sıfırlanır). 28 senaryo: sipariş → havale bildirimi → yönetici
  onayı → baskı onay görseli → müşteri onayı → kargo → fatura yükleme; teklif → siparişe çevirme →
  davet e-postası → şifre belirleme → fatura bilgisi + sözleşme onayı; kayıt, bot
  tuzağı, verilerimi indir, hesabımı kapat; sepet hatırlatması (görev, dönüş,
  sipariş bağlantısı); yönetim paneli erişimi, raporlar ve CSV; kartla ödeme (red, başarı, tekrar
  gelen dönüş, sahte dönüş, tutar uyuşmazlığı); panel ayarları (KDV dahil,
  teklif eşiği, kargo açıklaması, ekspres, onaysız üretim, kargo tarihi); bilgi
  sayfaları (menü, canlı bloklar, SSS, mobil menü, panelden düzenleme). E-postalar sahte
  SMTP'ye düşer, içerikleri (sözleşme eki dahil) testte kontrol edilir.
  GitHub Actions her push'ta tip kontrolü, lint, birim ve uçtan uca testleri
  çalıştırır (`.github/workflows/testler.yml`). Ayrıntı: README.md
- **Testlerin bulduğu hata (düzeltildi):** panelden ara bir fiyat kademesi
  silinirse ya da adet ilk kademenin altında kalırsa `resolveTier` üst sınırı
  olmayan (en ucuz) kademeye düşüyordu — o adetler en ucuz fiyattan sipariş
  edilebiliyordu. Artık fiyat çıkmaz, sayfa teklife yönlendirir.
- `src/proxy.ts` üretimde güvenli (`__Secure-`) oturum çerezi bekliyor; site
  `http://` üzerinden `next start` ile açılırsa giriş yapılmış sayfalar girişe
  döner. HTTPS arkasında (Vercel) sorun yok; yerelde `pnpm dev` kullanın.
- IP, `x-forwarded-for` başlığının ilk değerinden okunur. Vercel bu başlığı
  kendisi yazar (istemci sahteleyemez). Başka bir sunucuda önünde Nginx vb.
  varsa başlığı vekil sunucunun yazdığından emin olun; aksi halde IP sınırı
  aşılabilir (e-posta başına giriş sınırı yine geçerli).
- Bot tuzağı basit botları durdurur. Hedefli spam görülürse Cloudflare
  Turnstile eklenebilir (Cloudflare anahtarı gerekir).
