-- Faz 3: analitik ayarları (Google Analytics 4 / Google Ads)
-- Şema değişikliği yok; Yönetim › Ayarlar › Analitik bölümüne iki alan ekler.
-- Tekrar çalıştırılması güvenli. Supabase › SQL Editor'de çalıştırılabilir.

BEGIN;

INSERT INTO "Setting" ("key", "value", "label", "updatedAt") VALUES
  ('ga_measurement_id', 'null'::jsonb, 'Google Analytics 4 ölçüm kimliği (G-…)', NOW()),
  ('google_ads_id',     'null'::jsonb, 'Google Ads etiket kimliği (AW-…, isteğe bağlı)', NOW())
ON CONFLICT ("key") DO NOTHING;

COMMIT;
