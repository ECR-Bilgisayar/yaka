-- Bilgi sayfaları: Hakkımızda, İletişim, Nasıl Sipariş Verilir, Tasarım Rehberi,
-- Kargo ve Teslimat, Sıkça Sorulan Sorular + taslak SSS'ler.
--   1. Şema: SitePage'e grup (Kurumsal / Yardım / Yasal), sıra, menüde göster,
--      açıklama alanları (prisma/migrations/20261208100000_site_page_groups ile aynı).
--   2. Sayfalar ve SSS'ler TASLAK eklenir: Yönetim › İçerik'te okuyup "Yayında"
--      işaretleyin. Var olan sayfaya / soruya dokunulmaz.
--   3. Yasal metinler alt bilgide "Yasal" grubunda sıralanır.
-- Tekrar çalıştırılması güvenli. Supabase › SQL Editor'de çalıştırılabilir.

BEGIN;

-- CreateEnum (PostgreSQL'de CREATE TYPE IF NOT EXISTS yok; varsa atla)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'SitePageGroup') THEN
    CREATE TYPE "SitePageGroup" AS ENUM ('CORPORATE', 'HELP', 'LEGAL');
  END IF;
END $$;

-- AlterTable
ALTER TABLE "SitePage" ADD COLUMN IF NOT EXISTS "description" TEXT;
ALTER TABLE "SitePage" ADD COLUMN IF NOT EXISTS "group" "SitePageGroup" NOT NULL DEFAULT 'LEGAL';
ALTER TABLE "SitePage" ADD COLUMN IF NOT EXISTS "showInMenu" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "SitePage" ADD COLUMN IF NOT EXISTS "sortOrder" INTEGER NOT NULL DEFAULT 0;

INSERT INTO "SitePage" ("id", "slug", "title", "content", "isActive", "description", "group", "sortOrder", "showInMenu", "updatedAt")
VALUES (gen_random_uuid()::text, 'hakkimizda', 'Hakkımızda', 'Logolu Yaka İpi, {{sirket}} markasıdır. Kurumlar, fuar ve kongre organizatörleri ve etkinlik ekipleri için logolu yaka ipi ve yaka kartı üretiyoruz.

## Ne yapıyoruz

- Tek ve çift kancalı, farklı genişliklerde logolu yaka ipleri
- PVC ve ofset yaka kartları, isteğe bağlı yaka poşetiyle
- Kurumsal siparişler için teklif, cari çalışma ve fatura

## Nasıl çalışıyoruz

Sipariş vermek için bizi aramanıza gerek yok: ürünü seçin, tasarımınızı yükleyin, fiyatı anında görün. Ödemeniz bize ulaşınca tasarımınızı baskı ölçülerine yerleştirip **onayınıza gönderiyoruz**. Onay vermeden üretime başlamıyoruz; onayınızdan sonra üretim yaklaşık {{uretim_suresi}} sürer.

Siparişinizin her adımını hesabınızdan takip edebilir, faturanızı ve onayladığınız sözleşmeyi sipariş sayfanızdan indirebilirsiniz.

## Neden biz

- Fiyat sitede açık, adet arttıkça birim fiyat düşer
- Baskıdan önce dijital onay: ne basılacağını önceden görürsünüz
- Aynı siparişi tek tıkla tekrarlayabilirsiniz
- Yüksek adet ve özel işler için hızlı teklif

Sorularınız için [iletişim](/iletisim) sayfasından bize ulaşabilirsiniz.', false, 'Logolu Yaka İpi; kurumlar, fuarlar ve etkinlikler için logolu yaka ipi ve yaka kartı üretir. Sipariş, tasarım onayı ve takip tek yerden, online.', 'CORPORATE', 10, true, NOW())
ON CONFLICT ("slug") DO NOTHING;

INSERT INTO "SitePage" ("id", "slug", "title", "content", "isActive", "description", "group", "sortOrder", "showInMenu", "updatedAt")
VALUES (gen_random_uuid()::text, 'iletisim', 'İletişim', 'Sipariş, tasarım ya da fiyat hakkında sorunuz varsa aşağıdaki kanallardan bize ulaşabilirsiniz.

[[iletisim]]

## Teklif almak için

Yüksek adet, özel ölçü ya da birden fazla ürünlü işler için [teklif formunu](/teklif) doldurun; size özel fiyatla dönelim. Görüştüğümüz teklif, tek tıkla siparişe çevrilip sipariş sayfanıza gönderilir.

## Mevcut siparişiniz için

Siparişinizle ilgili her şeyi [Hesabım](/hesabim) sayfasından takip edebilirsiniz. Onay görseline yorum yazabilir, havale bildirebilir, faturanızı indirebilirsiniz.', false, 'Logolu Yaka İpi iletişim bilgileri: telefon, WhatsApp, e-posta ve adres. Yüksek adet ve özel işler için teklif formu.', 'CORPORATE', 20, true, NOW())
ON CONFLICT ("slug") DO NOTHING;

INSERT INTO "SitePage" ("id", "slug", "title", "content", "isActive", "description", "group", "sortOrder", "showInMenu", "updatedAt")
VALUES (gen_random_uuid()::text, 'nasil-siparis-verilir', 'Nasıl Sipariş Verilir', 'Siparişiniz birkaç dakikada tamamlanır. Adımlar aşağıda.

## 1. Ürünü seçin

[[urunler]]

Ürün sayfasında ip genişliği, baskı yüzü, aksesuar gibi seçenekleri ve adedi belirleyin. Fiyat, seçiminize göre anında hesaplanır. En az sipariş adedi {{min_adet}}''dir; adet arttıkça birim fiyat düşer.

## 2. Tasarımınızı yükleyin

Ürün sayfasındaki şablonu indirip tasarımınızı ölçüsünde hazırlayın ve yükleyin. Yüklediğiniz tasarım ürünün üzerinde anında görünür. Ayrıntılar için [Tasarım Rehberi](/tasarim-rehberi).

Tasarım yüklemek ve sipariş vermek için ücretsiz bir hesap açmanız gerekir.

## 3. Siparişi verin

Sepetinizi kontrol edin, teslimat ve fatura adresini girin, mesafeli satış sözleşmesini onaylayıp siparişi verin. Sipariş özetiniz ve onayladığınız sözleşme e-postanıza gelir.

## 4. Ödemeyi yapın

Sipariş sayfanızdaki hesaplardan birine havale/EFT yapıp **Havaleyi bildir** ile bize haber verin (açıklamaya sipariş numaranızı yazın). Kartla ödeme açıksa aynı sayfadan 3D Secure ile ödeyebilirsiniz.

## 5. Baskı onayını verin

Ödemeniz bize ulaşınca tasarımınızı baskı ölçülerine yerleştirip onay görselini gönderiyoruz. Sipariş sayfanızdan **onaylayın** ya da **değişiklik isteyin**. Onay için {{onay_suresi}} süreniz var; onayınız olmadan üretime başlamıyoruz.

## 6. Üretim ve kargo

Onayınızdan sonra üretim yaklaşık {{uretim_suresi}} sürer; tahmini kargo tarihi sipariş sayfanızda görünür. Kargoya verildiğinde takip numarası e-postanıza gelir. Kargo ücretleri için [Kargo ve Teslimat](/kargo-ve-teslimat).

## Yüksek adet ya da özel iş mi?

Sitede fiyatı görünmeyen adetler ve özel işler için [teklif formunu](/teklif) doldurun.', false, 'Logolu yaka ipi ve yaka kartı siparişi adım adım: ürün seçimi, tasarım yükleme, ödeme, baskı onayı, üretim ve kargo.', 'HELP', 10, true, NOW())
ON CONFLICT ("slug") DO NOTHING;

INSERT INTO "SitePage" ("id", "slug", "title", "content", "isActive", "description", "group", "sortOrder", "showInMenu", "updatedAt")
VALUES (gen_random_uuid()::text, 'tasarim-rehberi', 'Tasarım Rehberi', 'Tasarımınızı doğru hazırlarsanız onay ve üretim hızlı ilerler. Bu sayfada ölçüler, dosya türleri ve dikkat edilecekler var.

## Baskı ölçüleri

[[olculer]]

## Şablonlar

Tasarıma ürünün şablonuyla başlayın; ölçü baştan doğru olur.

[[sablonlar]]

## Dosya türleri

- **Tercih ettiğimiz:** vektörel PDF, AI veya EPS — her boyutta net basılır
- **Kabul ettiğimiz:** PSD, PNG, JPG, TIFF ve SVG
- Dosya en fazla 100 MB olabilir
- Yazılar vektörel dosyada eğriye (outline) çevrilmiş olmalı; değilse yazı tipi bizde farklı görünebilir

## Çözünürlük

PNG, JPG ve TIFF gibi piksel tabanlı dosyalarda baskı ölçüsünde en az 300 DPI önerilir. Yüklediğiniz dosyanın çözünürlüğü düşükse ürün sayfasında uyarı görürsünüz; siparişi yine de verebilirsiniz, onay görselinde son hali birlikte kontrol ederiz.

## Renk

- Ekranda gördüğünüz renk ile basılan renk arasında küçük farklar olabilir
- Kurumsal renginiz önemliyse Pantone kodunu sipariş notuna yazın
- Çok ince çizgi ve çok küçük yazılardan kaçının; yaka ipinde okunurluk azalır

## Yaka ipinde dikkat edilecekler

- Tasarımı şablondaki boy ve genişlikte hazırlayın; tek yüz ya da çift yüz baskı seçebilirsiniz
- Dar iplerde (10–15 mm) kısa yazı ve sade logo daha iyi sonuç verir

## Yaka kartında dikkat edilecekler

- Önemli yazı ve logoları kenardan en az 3 mm içeride tutun
- Kartın askıya takılacağı üst kısma önemli yazı koymayın
- Arka plan rengi kenara kadar uzanacaksa taşma payı bırakın

## Sonra ne olur?

Yüklediğiniz dosyayı baskı ölçülerine biz yerleştirir, **onayınıza göndeririz**. Gerekirse değişiklik isteyebilirsiniz; onayınız olmadan üretime başlamayız.

Tasarımınız hazır değilse ya da emin olamadıysanız [bize yazın](/iletisim).', false, 'Yaka ipi ve yaka kartı tasarımı nasıl hazırlanır: baskı ölçüleri, şablonlar, dosya türleri, çözünürlük ve renk.', 'HELP', 20, true, NOW())
ON CONFLICT ("slug") DO NOTHING;

INSERT INTO "SitePage" ("id", "slug", "title", "content", "isActive", "description", "group", "sortOrder", "showInMenu", "updatedAt")
VALUES (gen_random_uuid()::text, 'kargo-ve-teslimat', 'Kargo ve Teslimat', '## Üretim ve kargo süresi

Üretim, baskı onayınızı verdiğiniz andan itibaren başlar ve yaklaşık {{uretim_suresi}} sürer. Tahmini kargoya veriliş tarihi onayınızdan sonra sipariş sayfanızda görünür.

[[kargo]]

## Kargo takibi

Siparişiniz kargoya verildiğinde kargo firması ve takip numarası e-postanıza gelir; sipariş sayfanızdaki **Takip et** bağlantısından gönderinizi izleyebilirsiniz.

## Etkinlik tarihiniz yakınsa

Ödeme, onay ve kargo sürelerini hesaba katıp etkinliğinizden en az iki hafta önce sipariş vermenizi öneririz. Acil işler için sipariş öncesinde [bize yazın](/iletisim).', false, 'Logolu yaka ipi ve kart siparişlerinde üretim süresi, ekspres üretim, kargo ücretleri ve teslimat.', 'HELP', 30, false, NOW())
ON CONFLICT ("slug") DO NOTHING;

INSERT INTO "SitePage" ("id", "slug", "title", "content", "isActive", "description", "group", "sortOrder", "showInMenu", "updatedAt")
VALUES (gen_random_uuid()::text, 'sss', 'Sıkça Sorulan Sorular', 'Sipariş, tasarım, ödeme ve kargo hakkında en çok sorulanlar.

[[sss]]

Aradığınız cevabı bulamadıysanız [bize yazın](/iletisim).', false, 'Logolu yaka ipi ve yaka kartı siparişi hakkında sık sorulan sorular: adet, fiyat, tasarım, ödeme, fatura ve kargo.', 'HELP', 40, false, NOW())
ON CONFLICT ("slug") DO NOTHING;

UPDATE "SitePage" SET "group" = 'LEGAL', "sortOrder" = 10 WHERE "slug" = 'mesafeli-satis-sozlesmesi';
UPDATE "SitePage" SET "group" = 'LEGAL', "sortOrder" = 20 WHERE "slug" = 'iade-ve-iptal-kosullari';
UPDATE "SitePage" SET "group" = 'LEGAL', "sortOrder" = 30 WHERE "slug" = 'kvkk-aydinlatma-metni';
UPDATE "SitePage" SET "group" = 'LEGAL', "sortOrder" = 40 WHERE "slug" = 'gizlilik-politikasi';
UPDATE "SitePage" SET "group" = 'LEGAL', "sortOrder" = 50 WHERE "slug" = 'cerez-politikasi';

INSERT INTO "Faq" ("id", "question", "answer", "category", "isActive", "sortOrder", "updatedAt")
SELECT gen_random_uuid()::text, 'En az kaç adet sipariş verebilirim?', 'Her ürünün en az sipariş adedi ürün sayfasında yazar; yaka iplerinde ve kartlarda genellikle 50 adettir. Adet arttıkça birim fiyat düşer.', 'Sipariş', false, 10, NOW()
WHERE NOT EXISTS (SELECT 1 FROM "Faq" WHERE "question" = 'En az kaç adet sipariş verebilirim?');

INSERT INTO "Faq" ("id", "question", "answer", "category", "isActive", "sortOrder", "updatedAt")
SELECT gen_random_uuid()::text, 'Sitede fiyatı görünmeyen adetler için ne yapmalıyım?', 'Yüksek adetler ve özel işler için teklif formunu doldurun. Size özel fiyatla dönüyoruz; teklifi onaylarsanız sipariş sizin adınıza oluşturulur.', 'Sipariş', false, 20, NOW()
WHERE NOT EXISTS (SELECT 1 FROM "Faq" WHERE "question" = 'Sitede fiyatı görünmeyen adetler için ne yapmalıyım?');

INSERT INTO "Faq" ("id", "question", "answer", "category", "isActive", "sortOrder", "updatedAt")
SELECT gen_random_uuid()::text, 'Siparişimi nasıl takip ederim?', 'Hesabım sayfasında tüm siparişleriniz ve her siparişin durumu görünür. Her adımda e-posta ile de bilgilendiriyoruz.', 'Sipariş', false, 30, NOW()
WHERE NOT EXISTS (SELECT 1 FROM "Faq" WHERE "question" = 'Siparişimi nasıl takip ederim?');

INSERT INTO "Faq" ("id", "question", "answer", "category", "isActive", "sortOrder", "updatedAt")
SELECT gen_random_uuid()::text, 'Aynı siparişi tekrar verebilir miyim?', 'Evet. Hesabım sayfasındaki eski siparişinizde “Aynı siparişi tekrarla” butonu ürünleri ve tasarımı sepetinize ekler.', 'Sipariş', false, 40, NOW()
WHERE NOT EXISTS (SELECT 1 FROM "Faq" WHERE "question" = 'Aynı siparişi tekrar verebilir miyim?');

INSERT INTO "Faq" ("id", "question", "answer", "category", "isActive", "sortOrder", "updatedAt")
SELECT gen_random_uuid()::text, 'Hangi dosya türlerini yükleyebilirim?', 'PDF, AI, EPS, PSD, PNG, JPG, TIFF ve SVG. En iyi sonuç için vektörel PDF, AI veya EPS öneriyoruz. Dosya en fazla 100 MB olabilir.', 'Tasarım', false, 50, NOW()
WHERE NOT EXISTS (SELECT 1 FROM "Faq" WHERE "question" = 'Hangi dosya türlerini yükleyebilirim?');

INSERT INTO "Faq" ("id", "question", "answer", "category", "isActive", "sortOrder", "updatedAt")
SELECT gen_random_uuid()::text, 'Baskıdan önce nasıl görüneceğini görebilir miyim?', 'Evet. Tasarımınızı baskı ölçülerine yerleştirip onay görselini sipariş sayfanıza gönderiyoruz. Onaylamadan üretime başlamıyoruz.', 'Tasarım', false, 60, NOW()
WHERE NOT EXISTS (SELECT 1 FROM "Faq" WHERE "question" = 'Baskıdan önce nasıl görüneceğini görebilir miyim?');

INSERT INTO "Faq" ("id", "question", "answer", "category", "isActive", "sortOrder", "updatedAt")
SELECT gen_random_uuid()::text, 'Onay görselinde değişiklik isteyebilir miyim?', 'Evet. Sipariş sayfanızdaki “Değişiklik istiyorum” ile ne değişmesi gerektiğini yazın; düzeltilmiş görseli tekrar onayınıza gönderiyoruz.', 'Tasarım', false, 70, NOW()
WHERE NOT EXISTS (SELECT 1 FROM "Faq" WHERE "question" = 'Onay görselinde değişiklik isteyebilir miyim?');

INSERT INTO "Faq" ("id", "question", "answer", "category", "isActive", "sortOrder", "updatedAt")
SELECT gen_random_uuid()::text, 'Tasarımım yok, yardımcı olur musunuz?', 'Logonuz varsa genellikle yeterlidir; şablona yerleştirip onayınıza sunarız. Daha kapsamlı tasarım ihtiyacınız için bize yazın.', 'Tasarım', false, 80, NOW()
WHERE NOT EXISTS (SELECT 1 FROM "Faq" WHERE "question" = 'Tasarımım yok, yardımcı olur musunuz?');

INSERT INTO "Faq" ("id", "question", "answer", "category", "isActive", "sortOrder", "updatedAt")
SELECT gen_random_uuid()::text, 'Nasıl ödeme yapabilirim?', 'Sipariş sayfanızda açık olan yöntemlerle: havale/EFT (açıklamaya sipariş numaranızı yazıp “Havaleyi bildir” ile haber verin) ve açıksa kartla 3D Secure ödeme.', 'Ödeme ve fatura', false, 90, NOW()
WHERE NOT EXISTS (SELECT 1 FROM "Faq" WHERE "question" = 'Nasıl ödeme yapabilirim?');

INSERT INTO "Faq" ("id", "question", "answer", "category", "isActive", "sortOrder", "updatedAt")
SELECT gen_random_uuid()::text, 'Faturam ne zaman kesilir?', 'Faturanız siparişinize eklenir; e-postayla gönderilir ve sipariş sayfanızdan her zaman indirilebilir. Kurumsal fatura için firma bilgilerinizi hesabınızda ya da sipariş sırasında girin.', 'Ödeme ve fatura', false, 100, NOW()
WHERE NOT EXISTS (SELECT 1 FROM "Faq" WHERE "question" = 'Faturam ne zaman kesilir?');

INSERT INTO "Faq" ("id", "question", "answer", "category", "isActive", "sortOrder", "updatedAt")
SELECT gen_random_uuid()::text, 'Siparişim ne zaman elime geçer?', 'Üretim, baskı onayınızdan sonra başlar. Tahmini kargoya veriliş tarihi sipariş sayfanızda görünür; teslim süresi kargo firmasına ve adrese bağlıdır.', 'Kargo', false, 110, NOW()
WHERE NOT EXISTS (SELECT 1 FROM "Faq" WHERE "question" = 'Siparişim ne zaman elime geçer?');

INSERT INTO "Faq" ("id", "question", "answer", "category", "isActive", "sortOrder", "updatedAt")
SELECT gen_random_uuid()::text, 'Kargo ücreti ne kadar?', 'Kargo ücreti sipariş tutarına göre sepette hesaplanır ve sipariş vermeden önce görünür. Ayrıntılar Kargo ve Teslimat sayfasında.', 'Kargo', false, 120, NOW()
WHERE NOT EXISTS (SELECT 1 FROM "Faq" WHERE "question" = 'Kargo ücreti ne kadar?');

COMMIT;
