# Yaka İpi

Kurumsal yaka ipi ve kart baskısı için online sipariş sitesi + yönetim paneli.
Ürün, fiyat ve süreç kararları için [BRIEF.md](BRIEF.md).

## Yığın

| Katman | Seçim |
|---|---|
| Uygulama | Next.js 16 (App Router) · React 19 · TypeScript |
| Stil | Tailwind CSS 4 — tasarım tokenları `src/app/globals.css` |
| Veritabanı | PostgreSQL 16 · Prisma 7 (`@prisma/adapter-pg`) |
| Oturum | Auth.js v5 — credentials, JWT oturum, rol bazlı `src/proxy.ts` |
| Dosya | S3 uyumlu (R2 / MinIO / S3), presigned upload |
| Ödeme | Moka *(entegrasyon bekliyor — hesap bilgileri gelince)* |

## Kurulum

```bash
pnpm install
cp .env.example .env    # DATABASE_URL ve AUTH_SECRET doldurun
createdb yaka_ipi
pnpm db:migrate
pnpm db:seed            # ürünler, seçenekler, ayarlar + admin hesabı
pnpm dev
```

`pnpm db:seed` çıktısında oluşturulan admin e-postası ve şifresi yazar.
Sabitlemek için `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` kullanın.

## Komutlar

```bash
pnpm dev          # geliştirme sunucusu
pnpm build        # üretim derlemesi
pnpm typecheck    # tsc --noEmit
pnpm db:migrate   # şema değişikliği + migration
pnpm db:studio    # Prisma Studio
pnpm test         # birim testleri (fiyat, sipariş kuralları, raporlar…)
pnpm test:e2e     # uçtan uca testler — aşağıya bakın
```

## Uçtan uca testler

Gerçek tarayıcıyla (Playwright) sitenin ana akışlarını dener: sipariş → havale →
baskı onayı → kargo, teklif → sipariş → sözleşme onayı, kayıt ve KVKK (verilerimi
indir, hesabımı kapat), sepet hatırlatması, yönetim paneli ve raporlar.

```bash
createdb yaka_test
E2E_DATABASE_URL="postgresql://postgres:postgres@localhost:5432/yaka_test" pnpm test:e2e
```

- **Ayrı bir veritabanı gerekir ve her çalıştırmada sıfırlanır.** Adında `test`
  geçmeyen veritabanında çalışmayı reddeder — gerçek veritabanını vermeyin.
- Site 3200, sahte SMTP 2626 portunda açılır; e-postalar `e2e/.mail/` klasörüne
  düşer, hiçbir yere gönderilmez. Dosyalar yerel depoya (`.data/`) yazılır, S3'e
  gidilmez. Aynı klasörde `pnpm dev` açıksa önce kapatın.
- Tarayıcı ilk seferde: `pnpm exec playwright install chromium`.
- GitHub'da her push'ta otomatik çalışır (`.github/workflows/testler.yml`);
  hata olursa rapor "Actions" sekmesinde indirilebilir.


## Yapı

```
src/
  app/
    (auth)/            giriş & kayıt
    (site)/            müşteriye açık site
      urun/[slug]/     ürün konfigüratörü + canlı önizleme
      teklif/          teklif formu
      [slug]/          panelden yönetilen yasal metinler
    yonetim/           admin paneli
      fiyatlar/        adet kademeleri + seçenek fiyat farkları
      urunler/         ürün CRUD ve seçenek bağlama
      secenekler/      seçenek grubu ve değer CRUD
      icerik/          SSS, yasal metinler, şablon dosyaları
      siparisler/      liste, detay, durum akışı
      musteriler/      cari, indirim, yetki
      ayarlar/         KDV, kargo, havale hesapları, şirket bilgileri
    api/
      yukle/           dosya yükleme
      dosya/[...key]/  yetki kontrollü dosya servisi
    hesabim/           müşteri paneli
  lib/
    pricing.ts         fiyat motoru (kademe + seçenek farkı + indirim)
    money.ts           kuruş tabanlı para hesabı
    measure.ts         ölçü biçimlendirme (ip cm, kart mm)
    order-status.ts    durum etiketleri ve izinli geçişler
    storage.ts         S3 / yerel disk dosya deposu
    image-info.ts      PNG-JPEG başlığından ölçü ve DPI
    settings.ts        panelden yönetilen ayarlara tipli erişim
prisma/schema.prisma
```

## Fiyatlandırma nasıl çalışıyor

Kodda sabit fiyat yok. Birim fiyat iki kaynaktan gelir:

1. **`PriceTier`** — ürün + adet kademesi başına birim fiyat (50-100, 101-250, …)
2. **`OptionValue`** — seçenek başına adet başına fark (`unitPriceDelta`) ve
   sipariş başına sabit kalıp bedeli (`setupFee`)

Tek/çift kanca ve tek/çift yüz baskı birer seçenek olduğu için farkları da
panelden girilir. Tutarı girilmemiş kademe otomatik olarak "teklife yönlendir"
işaretli kalır; site fiyat uydurmaz, müşteriyi teklif formuna gönderir.

## Sipariş akışı

```
AWAITING_PAYMENT → PAYMENT_RECEIVED → PROOF_PENDING → PROOF_SENT
   → (REVISION_REQUESTED ⇄ PROOF_SENT) → PROOF_APPROVED
   → IN_PRODUCTION → SHIPPED → DELIVERED
```

`ON_HOLD` ve `CANCELLED` akışın dışındadır. İzinli geçişler
`src/lib/order-status.ts` içindeki `NEXT_STATUSES` ile sınırlıdır; her geçiş
`OrderEvent` olarak kaydedilir ve müşteri paneline yansır (`isPublic`).

## Dosya depolama

`S3_*` değişkenleri boşken yüklemeler proje içindeki `.data/uploads` klasörüne
yazılır; doldurulduğunda aynı anahtarlarla S3'e geçer, kod değişmez. Müşteri
tasarımları herkese açık değildir — `/api/dosya/...` rotası sahibi ve yönetici
dışında 403 döner.

## Yayına alma

Vercel + Neon + Supabase Storage adımları için [YAYIN.md](YAYIN.md).

## Durum ve sıradaki işler

Neyin hazır olduğu, yayın için yapılacaklar (SQL sırası, ortam değişkenleri)
ve bekleyen kararlar [DURUM.md](DURUM.md) içinde.
