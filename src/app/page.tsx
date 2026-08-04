import Link from "next/link";

import { prisma } from "@/lib/prisma";
import { formatPrintSize } from "@/lib/measure";

/**
 * Ana sayfa iskeleti. Tasarım kimliği (renk, tipografi, panel/badge dili) burada
 * uygulanıyor ama bölümler henüz asıl içerikleriyle dolu değil — ürün görselleri,
 * referanslar ve fiyat tablosu Mustafa Bey'den gelen veriyle tamamlanacak.
 */
export default async function HomePage() {
  const products = await prisma.product.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
    select: {
      id: true,
      slug: true,
      name: true,
      summary: true,
      kind: true,
      minQuantity: true,
      printWidthMm: true,
      printHeightMm: true,
    },
  });

  const lanyards = products.filter((product) => product.kind === "LANYARD");
  const cards = products.filter((product) => product.kind === "CARD");

  return (
    <>
      <header className="border-line border-b">
        <div className="shell flex h-16 items-center justify-between">
          <Link href="/" className="font-display text-lg font-bold tracking-tight">
            Yaka İpi
          </Link>
          <nav className="flex items-center gap-2">
            <Link href="/giris" className="btn btn-ghost px-3 py-2 text-sm">
              Giriş
            </Link>
            <Link href="/kayit" className="btn btn-primary px-3 py-2 text-sm">
              Kayıt ol
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="shell py-16 lg:py-24">
          <div className="max-w-2xl">
            <span className="badge">50 adetten başlayan üretim</span>
            <h1 className="mt-4 text-4xl leading-[1.1] font-bold lg:text-5xl">
              Kendi tasarımınızla kurumsal yaka ipi üretimi
            </h1>
            <p className="text-ink-soft mt-4 text-lg">
              Şablonu indirin, tasarımınızı yükleyin, baskı öncesi onayı verin. Üretip kapınıza
              teslim edelim.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/kayit" className="btn btn-primary">
                Tasarımını yükle
              </Link>
              <Link href="#urunler" className="btn btn-ghost">
                Ürünleri incele
              </Link>
            </div>
          </div>
        </section>

        <section id="urunler" className="shell pb-16">
          <h2 className="text-2xl font-bold">Yaka ipleri</h2>
          <div className="mt-5 grid gap-3 md:grid-cols-2">
            {lanyards.map((product) => (
              <article key={product.id} className="panel px-5 py-5">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-lg font-semibold">{product.name}</h3>
                  <span className="badge spec">
                    {formatPrintSize(product.kind, product.printWidthMm)}
                  </span>
                </div>
                <p className="text-ink-soft mt-2 text-sm">{product.summary}</p>
                <p className="text-ink-muted spec mt-4 text-sm">min {product.minQuantity} adet</p>
              </article>
            ))}
          </div>

          <h2 className="mt-12 text-2xl font-bold">Kart baskısı</h2>
          <div className="mt-5 grid gap-3 md:grid-cols-2">
            {cards.map((product) => (
              <article key={product.id} className="panel px-5 py-5">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-lg font-semibold">{product.name}</h3>
                  <span className="badge spec">
                    {formatPrintSize(product.kind, product.printWidthMm, product.printHeightMm)}
                  </span>
                </div>
                <p className="text-ink-soft mt-2 text-sm">{product.summary}</p>
                <p className="text-ink-muted spec mt-4 text-sm">min {product.minQuantity} adet</p>
              </article>
            ))}
          </div>
        </section>

        <section className="bg-ink text-paper py-14">
          <div className="shell max-w-3xl">
            <h2 className="text-2xl font-bold">Kurumsal siparişler</h2>
            <p className="text-paper/70 mt-3">
              Havale/EFT ile ödeme, e-fatura ve cari çalışma imkânı. Yüksek adetli işleriniz için
              teklif alın.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-line border-t py-8">
        <div className="shell text-ink-muted flex flex-wrap justify-between gap-3 text-sm">
          <span>© {new Date().getFullYear()} Yaka İpi</span>
          <span>Mesafeli satış sözleşmesi ve KVKK metinleri hazırlanıyor.</span>
        </div>
      </footer>
    </>
  );
}
