import Link from "next/link";

import { KnottedLanyard } from "@/components/illustrations";

/**
 * 404 içeriği — site içi (header/footer'lı) ve kök (hiçbir rotaya uymayan
 * adres) sayfalarında ortak.
 */
export function NotFoundContent() {
  return (
    <div className="shell grid items-center gap-10 py-16 lg:grid-cols-[1fr_1fr] lg:py-24">
      <div>
        <p className="eyebrow">Hata 404</p>
        <h1 className="display-lg mt-6 max-w-xl">
          Bu ip <span className="accent-word">düğüm</span> olmuş.
        </h1>
        <p className="lede mt-6 max-w-lg">
          Aradığınız sayfa taşınmış, kaldırılmış ya da adres yanlış yazılmış olabilir.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/" className="btn btn-primary">
            Ana sayfa
          </Link>
          <Link href="/#urunler" className="btn btn-ghost">
            Ürünler
          </Link>
          <Link href="/teklif" className="btn btn-ghost">
            Teklif iste
          </Link>
        </div>
      </div>
      <KnottedLanyard className="mx-auto w-full max-w-md" />
    </div>
  );
}
