import Link from "next/link";

export const metadata = { title: "Hesabınız kapatıldı", robots: { index: false } };

export default function AccountClosedPage() {
  return (
    <div className="shell max-w-2xl py-20">
      <h1 className="display-lg">Hesabınız kapatıldı.</h1>
      <p className="lede mt-4">
        Kişisel bilgileriniz silindi ve oturumunuz kapatıldı. Onay e-postasını eski adresinize
        gönderdik.
      </p>
      <p className="text-ink-soft mt-4">
        Siparişlerinizin kayıtları vergi ve ticaret mevzuatındaki saklama süreleri boyunca saklanır,
        başka bir amaçla kullanılmaz. Yeniden sipariş vermek isterseniz yeni bir hesap
        açabilirsiniz.
      </p>
      <Link href="/" className="btn btn-primary mt-8">
        Ana sayfa
      </Link>
    </div>
  );
}
