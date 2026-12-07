import type { Metadata } from "next";

import { Brand } from "@/components/brand";
import { NotFoundContent } from "@/components/not-found-content";

export const metadata: Metadata = { title: "Sayfa bulunamadı", robots: { index: false } };

/**
 * Hiçbir rotaya uymayan adresler (örn. /a/b/c) ve site düzeni dışındaki
 * notFound() çağrıları. Site düzeni burada yok; sade bir başlık çizilir.
 */
export default function RootNotFound() {
  return (
    <>
      <header className="border-line border-b">
        <div className="shell flex h-20 items-center">
          <Brand height={46} />
        </div>
      </header>
      <main className="flex-1">
        <NotFoundContent />
      </main>
    </>
  );
}
