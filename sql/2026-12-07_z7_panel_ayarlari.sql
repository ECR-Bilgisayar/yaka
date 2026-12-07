-- Panel ayarları ve karar bekleyen konular (Aralık 2026)
--   1. Terk edilen sepet hatırlatması AÇILIR (kurumsal + bireysel üyeler; her
--      e-postada ret bağlantısı var). Kapatmak için: Yönetim › Ayarlar.
--   2. Standart üretim süresi 5 iş günü (bir hafta) — yalnızca henüz girilmemişse.
--   3. Fuar açılış sayfasındaki teslim sorusunun cevabı somutlaştırılır
--      (metin panelden değiştirildiyse dokunulmaz).
--   4. "Üretim süresi" seçeneği (Standart / Ekspres) eklenir ve yaka ipi ile
--      kart ürünlerine bağlanır. Ekspres KAPALI başlar: Yönetim › Seçenekler'den
--      ücreti girilip açılınca ürün sayfasında görünür; süresi Ayarlar ›
--      "Ekspres üretim süresi".
-- Şema değişikliği yok. Tekrar çalıştırılması güvenli.
-- Supabase › SQL Editor'de çalıştırılabilir.

BEGIN;

UPDATE "Setting" SET "value" = 'true'::jsonb, "updatedAt" = NOW()
WHERE "key" = 'abandoned_cart_enabled';

UPDATE "Setting" SET "value" = '5'::jsonb, "updatedAt" = NOW()
WHERE "key" = 'production_days' AND "value" = 'null'::jsonb;

UPDATE "LandingPage"
SET "faqs" = replace("faqs"::text, 'Üretim süresi baskı onayını verdiğiniz andan itibaren başlar. Ödeme ve onay adımlarını da hesaba katıp etkinlik tarihinden en az iki hafta önce sipariş vermenizi öneririz; acil işler için bize yazın.', 'Üretim, baskı onayını verdiğiniz andan itibaren yaklaşık bir hafta (5 iş günü) sürer. Ödeme, onay ve kargo süresini de hesaba katıp etkinlik tarihinden en az iki hafta önce sipariş vermenizi öneririz; acil işler için bize yazın.')::jsonb, "updatedAt" = NOW()
WHERE "slug" = 'fuar-yaka-ipi' AND "faqs"::text LIKE '%' || 'Üretim süresi baskı onayını verdiğiniz andan itibaren başlar. Ödeme ve onay adımlarını da hesaba katıp etkinlik tarihinden en az iki hafta önce sipariş vermenizi öneririz; acil işler için bize yazın.' || '%';

INSERT INTO "Option" ("id", "code", "label", "inputType", "helpText", "sortOrder")
VALUES (gen_random_uuid()::text, 'production_speed', 'Üretim süresi', 'SELECT',
        'Ekspres üretimde siparişiniz sıradaki işlerin önüne alınır.', 60)
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "OptionValue" ("id", "optionId", "code", "label", "unitPriceDelta", "setupFee", "isDefault", "isActive", "sortOrder")
SELECT gen_random_uuid()::text, o.id, v.code, v.label, 0, 0, v.is_default, v.is_active, v.sort_order
FROM "Option" o
CROSS JOIN (VALUES
  ('standard', 'Standart', true,  true,  1),
  ('express',  'Ekspres',  false, false, 2)
) AS v(code, label, is_default, is_active, sort_order)
WHERE o.code = 'production_speed'
ON CONFLICT ("optionId", "code") DO NOTHING;

INSERT INTO "ProductOption" ("id", "productId", "optionId", "isRequired", "sortOrder")
SELECT gen_random_uuid()::text, p.id, o.id, false, 90
FROM "Product" p CROSS JOIN "Option" o
WHERE o.code = 'production_speed' AND p."kind" IN ('LANYARD', 'CARD')
ON CONFLICT ("productId", "optionId") DO NOTHING;

COMMIT;
