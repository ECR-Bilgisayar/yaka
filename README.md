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
```

## Yapı

```
src/
  app/
    (auth)/          giriş & kayıt
    yonetim/         admin paneli
      fiyatlar/      adet kademeleri + seçenek fiyat farkları
      siparisler/    liste, detay, durum akışı
      ayarlar/       KDV, kargo, üretim süresi, şirket bilgileri
    hesabim/         müşteri paneli
  lib/
    pricing.ts       fiyat motoru (kademe + seçenek farkı + indirim)
    money.ts         kuruş tabanlı para hesabı
    order-status.ts  durum etiketleri ve izinli geçişler
    storage.ts       presigned upload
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

## Sıradaki işler

- [ ] Ürün konfigüratörü (dosya yükleme + canlı önizleme)
- [ ] Sepet ve ödeme akışı
- [ ] Moka entegrasyonu
- [ ] Havale bildirimi ekranı
- [ ] Baskı öncesi onay (proof) gönderme/onaylama arayüzü
- [ ] Ana sayfa içeriği: gerçek üretim görselleri, şablon indirmeleri, SSS
- [ ] Mesafeli satış sözleşmesi & KVKK metinleri
