-- Faz 1: marka, e-posta bildirimleri, çerez bildirimi
-- Şema (tablo/kolon) değişikliği YOK. Sadece yeni ayar satırları ve boş bir
-- çerez politikası sayfası ekleniyor. Tekrar çalıştırılması güvenli: var olan
-- satırlara dokunmaz.
-- Supabase › SQL Editor'de çalıştırılabilir.

BEGIN;

-- Yönetim › Ayarlar ekranında görünecek yeni alanlar (boş başlar, panelden doldurulur)
INSERT INTO "Setting" ("key", "value", "label", "updatedAt") VALUES
  ('contact_email',      'null'::jsonb, 'İletişim e-postası (sitede gösterilir)', NOW()),
  ('contact_phone',      'null'::jsonb, 'İletişim telefonu (sitede gösterilir)', NOW()),
  ('notification_email', 'null'::jsonb, 'Yeni sipariş ve teklif bildirimlerinin gideceği e-posta (virgülle birden fazla)', NOW())
ON CONFLICT ("key") DO NOTHING;

-- Çerez politikası sayfası: içerik panelden girilip yayına alınana kadar
-- sitede görünmez (isActive = false). Yayına alınınca çerez bandı bu sayfaya
-- bağlantı verir.
INSERT INTO "SitePage" ("id", "slug", "title", "content", "isActive", "updatedAt", "createdAt")
VALUES (gen_random_uuid()::text, 'cerez-politikasi', 'Çerez Politikası', '', false, NOW(), NOW())
ON CONFLICT ("slug") DO NOTHING;

COMMIT;
