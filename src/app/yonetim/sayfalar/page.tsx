import Link from "next/link";

import { prisma } from "@/lib/prisma";

export const metadata = { title: "Açılış Sayfaları" };

export default async function LandingPagesAdmin() {
  const pages = await prisma.landingPage.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, slug: true, heading: true, title: true, isActive: true, updatedAt: true },
  });

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Açılış Sayfaları</h1>
          <p className="text-ink-muted mt-1 max-w-2xl text-sm">
            “Yaka ipi fiyatları”, “fuar yaka ipi” gibi aramalar için sayfalar. Metni buradan
            yazarsınız; fiyat tablosu, ürünler ve minimum adet sitedeki güncel verilerden otomatik
            gelir. Yayındaki sayfalar site haritasına ve footer’a eklenir.
          </p>
        </div>
        <Link href="/yonetim/sayfalar/yeni" className="btn btn-primary">
          + Yeni sayfa
        </Link>
      </header>

      <section className="panel overflow-hidden">
        {pages.length === 0 ? (
          <p className="text-ink-muted px-4 py-12 text-center text-sm">Henüz açılış sayfası yok.</p>
        ) : (
          <ul className="divide-line-soft divide-y">
            {pages.map((page) => (
              <li key={page.id}>
                <Link
                  href={`/yonetim/sayfalar/${page.id}`}
                  className="hover:bg-paper-sunken/60 flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="font-medium">{page.heading}</p>
                    <p className="text-ink-muted spec truncate text-xs">/{page.slug}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-ink-muted spec text-xs">
                      {page.updatedAt.toLocaleDateString("tr-TR")}
                    </span>
                    <span
                      className={`badge ${
                        page.isActive ? "border-sage-500/25 bg-sage-50 text-sage-600" : ""
                      }`}
                    >
                      {page.isActive ? "Yayında" : "Taslak"}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
