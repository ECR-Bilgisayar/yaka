-- İkinci onay hatırlatmasının aralığı panelden: Yönetim › Ayarlar › Üretim & onay
-- Şema değişikliği yok. Varsayılan 2 gün; 0 = ikinci hatırlatma gönderilmez.
-- Tekrar çalıştırılması güvenli. Supabase › SQL Editor'de çalıştırılabilir.

BEGIN;

INSERT INTO "Setting" ("key", "value", "label", "updatedAt") VALUES
  ('proof_second_reminder_days', '2'::jsonb,
   'İkinci onay hatırlatması, ilkinden kaç gün sonra (0 = gönderme)', NOW())
ON CONFLICT ("key") DO NOTHING;

COMMIT;
