# Yayına alma

Vercel + Neon (Postgres) + Supabase Storage kurulumu. Sırayla yapılacak işler.

> **Hesap açma ve ödeme adımlarını sizin yapmanız gerekiyor** — parola girmem
> gereken yerlerde ilerleyemem. Her adımda ne kopyalayıp nereye yapıştıracağınızı
> yazdım.

---

## 1. Kodu GitHub'a koy

```bash
gh repo create ecr-yaka-ipi --private --source=. --push
```

`gh` kurulu değilse GitHub'da boş bir **private** repo açıp:

```bash
git remote add origin https://github.com/<kullanici>/ecr-yaka-ipi.git
git push -u origin main
```

`.env` gitignore'da — gerçek şifreler repoya gitmiyor, kontrol edildi.

---

## 2. Veritabanı — Neon

1. [neon.tech](https://neon.tech) → GitHub ile giriş → yeni proje
2. Bölge: **Frankfurt** (Türkiye'ye en yakını, gecikme düşük)
3. Dashboard → **Connection string** → *Pooled connection* olanı kopyala
4. Sonu `?sslmode=require` ile bitmeli

Ücretsiz katman 0.5 GB veri + 190 saat/ay hesaplama veriyor. Bu proje için
fazlasıyla yeter; dolarsa Supabase'e taşımak yarım saatlik iş.

---

## 3. Dosya depolama — Supabase Storage

1. [supabase.com](https://supabase.com) → yeni proje (bölge: **Frankfurt**)
2. **Storage** → yeni bucket: `yaka-ipi`
   - Public **kapalı** kalsın; müşteri tasarımları herkese açık olmamalı.
     Şablon ve örnek dosyalar zaten uygulama üzerinden servis ediliyor.
3. **Project Settings → Storage → S3 Connection** → *Enable*
4. Şu dört değeri kopyala: endpoint, region, access key ID, secret access key

Supabase Storage S3 uyumlu olduğu için kodda değişiklik gerekmiyor; sadece
aşağıdaki değişkenleri doldurmak yeterli.

### Büyük dosyalar ve doğrudan yükleme

Tasarım dosyaları (100 MB'a kadar) tarayıcıdan **doğrudan** depoya yüklenir;
uygulama sunucusunun istek sınırına (Vercel'de ~4,5 MB) takılmaz. Bunun için
bucket'ın tarayıcıdan gelen `PUT` isteğine izin vermesi (CORS) gerekir.

Doğrudan yükleme olmazsa site otomatik olarak sunucu üzerinden yüklemeye
düşer; küçük dosyalar yine yüklenir ama Vercel'de 4,5 MB üstü dosyalar hata
verir. Kontrol: büyük bir PDF yükleyin; tarayıcı konsolunda
`[yukle] doğrudan yükleme başarısız` görüyorsanız bucket CORS ayarı eksiktir.

---

## 4. Vercel

1. [vercel.com](https://vercel.com) → GitHub ile giriş → **Add New Project** →
   repoyu seç
2. Framework: Next.js (otomatik algılar)
3. **Build Command**'ı şununla değiştir:

```
pnpm build:deploy
```

Bu komut önce veritabanı migration'larını uygular, sonra derler. Böylece her
yayında şema güncel kalır.

4. **Environment Variables** — hepsi Production + Preview için:

| Değişken | Değer |
|---|---|
| `DATABASE_URL` | Neon pooled connection string |
| `AUTH_SECRET` | `openssl rand -base64 32` çıktısı |
| `AUTH_URL` | `https://alanadiniz.com` |
| `AUTH_TRUST_HOST` | `true` |
| `S3_ENDPOINT` | `https://<proje-ref>.supabase.co/storage/v1/s3` |
| `S3_REGION` | Supabase'in verdiği bölge (örn. `eu-central-1`) |
| `S3_BUCKET` | `yaka-ipi` |
| `S3_ACCESS_KEY_ID` | Supabase S3 access key |
| `S3_SECRET_ACCESS_KEY` | Supabase S3 secret |
| `S3_PUBLIC_BASE_URL` | **Boş bırakın** (bucket private). Dolu olursa ürün görselleri ve şablonlar bu adresten istenir, private bucket'ta açılmaz. Sadece herkese açık ayrı bir bucket kullanılırsa doldurulur. |
| `NEXT_PUBLIC_SITE_URL` | `https://alanadiniz.com` |
| `SMTP_HOST` | E-posta sunucusu (örn. `smtp.yandex.com.tr`) |
| `SMTP_PORT` | `587` (STARTTLS) ya da `465` (SSL) |
| `SMTP_USER` / `SMTP_PASSWORD` | Gönderen posta kutusunun bilgileri |
| `MAIL_FROM` | `Logolu Yaka İpi <bilgi@logoluyakaipi.com>` |
| `MAIL_ADMIN_TO` | *(isteğe bağlı)* Panelde bildirim adresi boşsa kullanılır |
| `CRON_SECRET` | `openssl rand -base64 32` çıktısı — günlük hatırlatma görevi için |

5. **Deploy**

---

### Zamanlanmış görev (günlük hatırlatmalar)

`vercel.json` içindeki görev her gün 10:00'da (TSİ) `/api/cron/gunluk`
adresini çağırır; Vercel `CRON_SECRET` değerini başlıkta kendisi gönderir.
Görev iki iş yapar:

- **Baskı onayı hatırlatması:** onay görselinin son günü (Ayarlar › Onay
  bekleme süresi) geçmiş ve müşteri yanıt vermemişse müşteriye hatırlatma
  gider; hâlâ yanıt yoksa ikinci ve son hatırlatma (varsayılan 2 gün sonra;
  Ayarlar › Üretim & onay'dan değişir, 0 = gönderme). Yöneticiye o günün
  listesi gider. Her zaman açık.
- **Terk edilen sepet hatırlatması:** panelden açılana kadar (Ayarlar › Sepet
  hatırlatma) hiçbir şey göndermez.

Vercel Pro planındaysanız `schedule` değerini saatlik (`0 * * * *`)
yapabilirsiniz; Hobby planı günde bir çalıştırmaya izin verir.

Vercel dışı bir sunucuda aynı adresi bir zamanlayıcıyla çağırın:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://alanadiniz.com/api/cron/gunluk
```

## 5. İlk veriyi yükle

Yayın tamamlandıktan sonra, yerel makineden üretim veritabanına bağlanıp
ürünleri ve seçenekleri oluştur:

```bash
DATABASE_URL="<neon-connection-string>" SEED_ADMIN_EMAIL="siz@ecrbilgisayar.com" SEED_ADMIN_PASSWORD="<güçlü-bir-şifre>" pnpm db:seed
```

> **Veritabanı zaten kuruluysa** (seed daha önce çalıştıysa) seed yerine
> `sql/` klasöründeki dosyaları DURUM.md'de yazan sırayla çalıştırın; yeni ayar
> alanlarını ve açılış sayfası taslaklarını onlar ekler.

Bu komut ürünleri, seçenek gruplarını, ayarları ve yönetici hesabını açar.
Fiyatları **oluşturmaz** — onları panelden gireceksiniz.

---

## 6. Alan adını bağla

Vercel → proje → **Settings → Domains** → alan adını ekle.

Vercel size iki kayıt verir; alan adının DNS panelinde (GoDaddy, Natro,
Cloudflare, hangisiyse) şunları girin:

| Tür | Ad | Değer |
|---|---|---|
| A | `@` | `76.76.21.21` |
| CNAME | `www` | `cname.vercel-dns.com` |

Alt alan adı kullanacaksanız (`yakaipi.ecrbilgisayar.com`) sadece bir CNAME
yeterli. SSL sertifikasını Vercel otomatik alır, ~1 dakika sürer.

`AUTH_URL` ve `NEXT_PUBLIC_SITE_URL` değişkenlerini bağladığınız alan adıyla
güncelleyip yeniden deploy edin.

---

## 7. Yayın sonrası panelden girilecekler

Site açıldığında `/yonetim` adresine yönetici hesabıyla girip:

- [ ] **Fiyatlar** — adet kademeleri ve birim fiyatlar, seçenek fiyat farkları
- [ ] **Seçenekler** — satılacak ip genişlikleri, baskı teknikleri, aksesuarlar
- [ ] **Ayarlar** — KDV, üretim süresi, kargo kuralları, **havale hesapları**,
      şirket ünvanı/vergi bilgileri, WhatsApp numarası
- [ ] **İçerik** — mesafeli satış sözleşmesi, KVKK metni, iade koşulları
      (bunlar yayınlanmadan sipariş almak yasal risk taşır), SSS, şablon dosyaları
- [ ] **Ürünler** — ürün görselleri ve açıklamalar

Fiyat girilmeyen üründe site tutar göstermez, teklif formuna yönlendirir.
Yasal metin girilmeyen sayfa yayınlanmaz.

---

## Bilinen eksikler

| Konu | Durum |
|---|---|
| Online ödeme (Moka) | **Altyapı hazır, Moka'ya özel kısım bekliyor.** Kartla ödeme akışı (başlatma, dönüş, sipariş "ödeme alındı", e-postalar, kayıtlar) test sağlayıcısıyla çalışıyor. `src/lib/payments/moka.ts` içindeki iki fonksiyon Moka dokümanına göre tamamlanınca açılır. O zamana kadar müşteri havaleyle öder. |
| E-fatura entegrasyonu | Yok — sağlayıcı seçilince |

---

## Sonradan Moka bağlanırken

Ayrıntı DURUM.md › "Kartla ödeme (Moka)". Kısaca:

1. Moka'dan hangi ürünün açık olduğunu öğrenin: **Ortak Ödeme Sayfası** (kart
   Moka'nın sayfasında girilir — önerilen) ya da 3D doğrudan ödeme.
2. `src/lib/payments/moka.ts` içinde `start` ve `verifyCallback`'i Moka
   dokümanına göre doldurun, `IMPLEMENTED = true` yapın.
3. `.env`: `PAYMENT_PROVIDER="moka"`, `MOKA_DEALER_CODE`, `MOKA_USERNAME`,
   `MOKA_PASSWORD`, önce `MOKA_TEST_MODE="true"` ile Moka test kartlarıyla deneyin.
4. Moka panelinde dönüş adresi: `https://logoluyakaipi.com/api/odeme/moka`.
