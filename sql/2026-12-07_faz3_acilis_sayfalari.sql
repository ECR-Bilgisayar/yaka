-- Faz 3: arama motoru açılış sayfaları
-- 1) LandingPage tablosu (prisma/migrations/*_landing_pages ile aynı, tekrar
--    çalıştırılması güvenli). Yayına `pnpm build:deploy` ile çıkılıyorsa bu
--    kısım zaten otomatik uygulanır; elle çalıştırmak da sorun çıkarmaz.
-- 2) Beş başlangıç sayfası — TASLAK olarak (isActive = false) eklenir.
--    Metinleri Yönetim › Açılış Sayfaları'ndan okuyup "Yayında" işaretleyin.
--    Var olan adreslere dokunmaz.
-- Kaynak: prisma/landing-pages.json (seed de aynı dosyayı kullanır).
-- Supabase › SQL Editor'de çalıştırılabilir.

BEGIN;

-- Tekrar çalıştırılması güvenli (IF NOT EXISTS): SQL Supabase'de elle uygulanmış
-- olsa da `prisma migrate deploy` hata vermeden kaydı tamamlar.

-- CreateTable
CREATE TABLE IF NOT EXISTS "LandingPage" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "heading" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "intro" TEXT NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "productKind" "ProductKind",
    "showPriceTable" BOOLEAN NOT NULL DEFAULT true,
    "faqs" JSONB NOT NULL DEFAULT '[]',
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LandingPage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "LandingPage_slug_key" ON "LandingPage"("slug");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "LandingPage_isActive_sortOrder_idx" ON "LandingPage"("isActive", "sortOrder");

INSERT INTO "LandingPage"
  ("id", "slug", "title", "heading", "description", "intro", "body", "productKind",
   "showPriceTable", "faqs", "isActive", "sortOrder", "createdAt", "updatedAt")
VALUES
  (gen_random_uuid()::text, 'yaka-ipi-fiyatlari', 'Logolu Yaka İpi Fiyatları | Adet Kademeli Fiyat Tablosu', 'Logolu yaka ipi fiyatları', 'Logolu yaka ipi fiyatları adet kademesine göre. Tek ve çift kanca, ip genişliği ve baskı yüzüne göre fiyatı anında hesaplayın, tasarımınızı yükleyin.', 'Yaka ipi fiyatı en çok adete göre değişir: adet arttıkça birim fiyat düşer. Aşağıdaki tablo güncel kademeleri gösteriyor. Kendi seçimlerinizle kesin tutarı ürün sayfasında saniyeler içinde hesaplayabilirsiniz.', '## Yaka ipi fiyatını neler belirler?

- Adet: sipariş büyüdükçe birim fiyat bir alt kademeye iner.
- İp genişliği: geniş ipte baskı alanı ve malzeme artar.
- Baskı yüzü: tek yüz ya da çift yüz baskı.
- Kanca tipi: tek kanca ya da çift kanca.
- Aksesuarlar: kartlık, klips gibi ek parçalar.

Her seçeneğin adet başına farkı ürün sayfasında seçeneğin yanında yazar. Seçtikçe toplam tutar canlı olarak güncellenir; sürpriz kalem yoktur.

## Fiyat nasıl hesaplanır?

Ürün sayfasında adet, genişlik ve baskı seçeneklerini işaretleyin. Birim fiyat, ara toplam, KDV ve kargo ayrı ayrı gösterilir. Bir üst kademeye yaklaştığınızda birim fiyatın ne kadar düşeceği de yazılır; birkaç adet eklemek bazen toplamı neredeyse değiştirmez.

## Yüksek adetlerde teklif

Tablodaki kademelerin üstündeki adetler ve özel işler (özel aksesuar, aynı siparişte birden fazla tasarım) için teklif formunu doldurun. Adedinizi ve tasarımınızı inceleyip size özel fiyat gönderiyoruz.', 'LANYARD'::"ProductKind", true, '[{"question": "Fiyatlara KDV dahil mi?", "answer": "Tablodaki birim fiyatlar KDV hariçtir. Sepette ve sipariş özetinde KDV ayrı satır olarak gösterilir."}, {"question": "Kalıp ya da kurulum bedeli var mı?", "answer": "Bazı seçeneklerde sipariş başına tek seferlik kurulum bedeli olabilir. Varsa ürün sayfasında seçeneğin yanında yazar ve toplam tutara ayrı satır olarak eklenir."}, {"question": "Fiyat tablosundaki tutar kesin mi?", "answer": "Tablo, standart seçeneklerle adet başına başlangıç fiyatını gösterir. Seçtiğiniz genişlik, baskı yüzü ve aksesuarlarla kesin tutarı ürün sayfasında görürsünüz; siparişte ödediğiniz tutar odur."}, {"question": "Kurumsal firmalara özel fiyat veriyor musunuz?", "answer": "Düzenli sipariş veren kurumsal müşterilerimize hesaplarına tanımlı özel indirim uygulayabiliyoruz. Teklif formundan ya da bize yazarak bilgi alabilirsiniz."}]'::jsonb, false, 10, NOW(), NOW()),
  (gen_random_uuid()::text, 'baskili-yaka-ipi', 'Baskılı Yaka İpi | Logonuzla Özel Baskı, Online Sipariş', 'Baskılı yaka ipi', 'Firmanızın logosuyla baskılı yaka ipi. Şablonu indirin, tasarımınızı yükleyin, baskı öncesi onayınızı verin; üretip kapınıza teslim edelim.', 'Logonuzun, renklerinizin ve iletişim bilgilerinizin ipin üzerinde boydan boya basıldığı yaka ipleri. Siparişi baştan sona online verirsiniz; baskıdan önce son halini görüp onaylamadan üretime geçmeyiz.', '## Nasıl sipariş verilir?

- Şablonu indirin: ip ölçülerine göre hazırlanmış şablon ürün sayfasında.
- Tasarımınızı yükleyin: ürün sayfasında ipin üzerinde canlı önizleme görürsünüz.
- Ödemeyi yapın: havale/EFT ile ödeyip sipariş sayfanızdan bildirebilirsiniz.
- Onaylayın: tasarımınızı baskı ölçülerine yerleştirip size onay görseli göndeririz.
- Teslim alın: onayınızdan sonra üretip kargoya veririz, takip numarası e-postanıza gelir.

## Baskı dosyası nasıl hazırlanır?

En iyi sonuç vektörel dosyayla alınır: PDF, AI ya da EPS. PSD, PNG, JPG ve TIFF de kabul ediyoruz; dosya başına 100 MB''a kadar yükleyebilirsiniz.

PNG ve JPG dosyalarda çözünürlüğü yükleme anında kontrol ediyoruz. 150 DPI altındaki dosyalarda uyarı görürsünüz; siparişi yine verebilirsiniz, üretimden önce dosyanızı biz de kontrol edip gerekirse sizi ararız.

## Baskı öncesi onay neden önemli?

Yaka ipi dar ve uzun bir yüzey; logonun boyutu, tekrar aralığı ve yazıların okunurluğu ekranda göründüğünden farklı olabilir. Bu yüzden her siparişte basılacak son hali görsel olarak gönderiyoruz. Değişiklik isterseniz notunuzu yazmanız yeterli; yeni sürümü hazırlayıp tekrar onayınıza sunuyoruz.', 'LANYARD'::"ProductKind", true, '[{"question": "Tasarımım yoksa ne yapmalıyım?", "answer": "Logonuzu ve ipte görmek istediğiniz yazıları teklif formundan iletin; tasarım konusunda size yardımcı olalım."}, {"question": "Onay görselini nasıl göreceğim?", "answer": "Görsel hazır olduğunda e-posta alırsınız. Hesabınızdaki sipariş sayfasından görseli inceleyip onaylayabilir ya da değişiklik isteyebilirsiniz."}, {"question": "Onay verdikten sonra değişiklik yapabilir miyim?", "answer": "Onaydan sonra sipariş üretime alınır, bu yüzden değişiklik yapılamaz. Onaylamadan önce yazım, renk ve yerleşimi dikkatle kontrol etmenizi öneririz."}, {"question": "Hangi dosya tiplerini kabul ediyorsunuz?", "answer": "PDF, AI, EPS, PSD, PNG, JPG ve TIFF. Mümkünse vektörel (PDF, AI, EPS) dosya gönderin."}]'::jsonb, false, 20, NOW(), NOW()),
  (gen_random_uuid()::text, 'fuar-yaka-ipi', 'Fuar ve Etkinlik Yaka İpi | Logolu Yaka İpi ve Kart', 'Fuar, kongre ve etkinlik yaka ipleri', 'Fuar, kongre, seminer ve kurumsal etkinlikler için logolu yaka ipi ve yaka kartı. Tasarımınızı yükleyin, onaylayın, etkinliğinizden önce kapınıza gelsin.', 'Etkinlikte yaka ipi markanızın en çok görünen yüzlerinden biri: her katılımcının boynunda, her fotoğrafta. Yaka ipi ve yaka kartını aynı yerden sipariş verin, ikisi birbiriyle uyumlu gelsin.', '## Etkinlik için planlama

- Tarihten geriye sayın: tasarım onayı, üretim ve kargo süresini hesaba katın. Güncel üretim süresi sayfanın üstünde yazar.
- Katılımcı sayısının biraz üstünde sipariş verin: son dakika kayıtları ve ekip için yedek kalsın.
- Kart ve ipi birlikte düşünün: kart ölçüsünü ve kartlığı ipe göre seçin.

## Yaka ipi ve kart birlikte

Yaka iplerinin yanında PVC ve ofset yaka kartı baskısı da yapıyoruz. Ofset kart seçerseniz kartı koruyan yaka poşetini de siparişe ekleyebilirsiniz.

## Sponsorlu etkinlikler

Sponsor logolarını ip üzerinde sırayla tekrar eden bir tasarımla basabiliriz. Birden fazla tasarımın aynı siparişte olacağı işler için teklif formundan bize yazın.', NULL, true, '[{"question": "Etkinliğe yetişmesi için ne zaman sipariş vermeliyim?", "answer": "Üretim süresi baskı onayını verdiğiniz andan itibaren başlar. Ödeme ve onay adımlarını da hesaba katıp etkinlik tarihinden en az iki hafta önce sipariş vermenizi öneririz; acil işler için bize yazın."}, {"question": "Yaka kartlarına isim basıyor musunuz?", "answer": "Kişiye özel isimli kart işleri için teklif formundan katılımcı sayısını ve kart tasarımınızı iletin."}, {"question": "Personel ve ziyaretçi iplerini farklı renkte yaptırabilir miyim?", "answer": "Evet. Her grup için ayrı renkte tasarım hazırlayabilirsiniz; her tasarım ayrı üretilir. Adetlerinizi teklif formunda belirtin, size toplu fiyat verelim."}]'::jsonb, false, 30, NOW(), NOW()),
  (gen_random_uuid()::text, 'kurumsal-yaka-ipi', 'Kurumsal Yaka İpi | Firmalara Özel Logolu Yaka İpi', 'Kurumsal yaka ipi', 'Firmanıza özel logolu yaka ipi. Kurumsal hesapla fatura bilgilerinizi kaydedin, havale/EFT ile ödeyin, önceki siparişinizi tek tıkla tekrarlayın.', 'Personel kartları, ziyaretçi kartları ve kurumsal etkinlikler için yaka ipi siparişini bir kez kurun, sonra tek tıkla tekrarlayın. Kurumsal hesabınızda firma ve fatura bilgileriniz kayıtlı kalır.', '## Kurumsal hesapla sipariş

- Firma ünvanı, vergi dairesi ve vergi numaranızla kurumsal hesap açın.
- Fatura ve teslimat adreslerinizi kaydedin; her siparişte yeniden yazmayın.
- Siparişlerinizin durumunu hesabınızdan izleyin: ödeme, baskı onayı, üretim, kargo.

## Aynı siparişi tekrarla

Yeni personel geldiğinde ya da stok bittiğinde önceki siparişinizi hesabınızdan tek tıkla sepete ekleyin. Tasarım dosyanız da birlikte gelir; sadece adedi güncelleyip siparişi verirsiniz. Fiyat, o günün güncel fiyatıyla hesaplanır.

## Ödeme

Havale/EFT ile ödeyebilirsiniz. Ödemeyi yaptıktan sonra sipariş sayfanızdan bildirin, isterseniz dekontu ekleyin; hesabımıza geçtiğinde onaylayıp size e-posta göndeririz.

## Düzenli siparişlerde özel fiyat

Düzenli çalıştığımız firmalara hesaplarına tanımlı özel indirim uyguluyoruz; indirim, sitede gördüğünüz fiyata otomatik yansır. Bilgi için teklif formundan bize ulaşın.', 'LANYARD'::"ProductKind", true, '[{"question": "Fatura kime kesilir?", "answer": "Siparişte seçtiğiniz fatura adresine ve kurumsal hesabınızdaki firma bilgilerine göre kesilir."}, {"question": "Birden fazla teslimat adresine gönderebilir miyim?", "answer": "Her sipariş tek adrese gönderilir. Farklı şubeler için ayrı siparişler verebilir ya da teklif formundan toplu dağıtım için bize yazabilirsiniz."}, {"question": "Siparişimin durumunu nereden takip ederim?", "answer": "Hesabım › Siparişlerim sayfasından. Ödeme onayı, baskı onay görseli ve kargo bilgisi gibi her adımda ayrıca e-posta da gönderiyoruz."}]'::jsonb, false, 40, NOW(), NOW()),
  (gen_random_uuid()::text, 'yaka-karti-baski', 'Yaka Kartı Baskı | PVC ve Ofset Kart, Yaka Poşeti', 'Yaka kartı baskı', 'PVC (90 × 130 mm) ve ofset (100 × 140 mm) yaka kartı baskı. Ofset kartlar için yaka poşeti seçeneği. Tasarımınızı yükleyin, onaylayın, üretelim.', 'Personel, ziyaretçi ve etkinlik kartlarınızı yaka ipinizle uyumlu basıyoruz. İki seçenek var: dayanıklı PVC kart ve ekonomik ofset kart.', '## PVC kart

90 × 130 mm dikey kart. Sert ve dayanıklı yapısıyla uzun süre kullanılacak personel kartları ve sık kullanılan ziyaretçi kartları için uygundur.

## Ofset kart

100 × 140 mm dikey kart. Tek seferlik etkinlikler, kongre ve fuarlar için ekonomik çözüm. Ofset kartı seçtiğinizde kartı koruyan şeffaf yaka poşetini de siparişe ekleyebilirsiniz.

## Kart tasarımı

Kart ölçüsünde hazırlanmış tasarımınızı ürün sayfasından yükleyin; önizlemede kartın doğru en-boy oranıyla görürsünüz. Baskıdan önce son hali onayınıza gönderiyoruz.', 'CARD'::"ProductKind", true, '[{"question": "PVC kart mı, ofset kart mı seçmeliyim?", "answer": "Uzun süre kullanılacak kartlar için PVC, tek seferlik etkinlikler için ofset kart daha uygundur."}, {"question": "Yaka poşeti hangi kartlarda var?", "answer": "Yaka poşeti seçeneği ofset kartlarda sunuluyor; ürün sayfasında ofset kartı seçtiğinizde çıkar."}, {"question": "Yaka ipi ve kartı aynı siparişte alabilir miyim?", "answer": "Evet. İkisini de sepete ekleyip tek siparişte verebilirsiniz."}]'::jsonb, false, 50, NOW(), NOW())
ON CONFLICT ("slug") DO NOTHING;

COMMIT;
