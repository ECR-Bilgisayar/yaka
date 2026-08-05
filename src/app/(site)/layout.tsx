import Link from "next/link";

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { loadSettings, readText } from "@/lib/settings";
import { getCartCount } from "@/lib/cart";
import { Brand, BRAND_NAME } from "@/components/brand";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [user, pages, settings] = await Promise.all([
    getCurrentUser(),
    prisma.sitePage.findMany({
      where: { isActive: true },
      orderBy: { title: "asc" },
      select: { slug: true, title: true },
    }),
    loadSettings(["whatsapp_number", "company_legal_name"]),
  ]);

  const whatsapp = readText(settings, "whatsapp_number");
  const legalName = readText(settings, "company_legal_name");
  const cartCount = user ? await getCartCount(user.id) : 0;

  return (
    <>
      <header className="border-line bg-paper/90 sticky top-0 z-30 border-b backdrop-blur">
        <div className="shell flex h-20 items-center justify-between gap-4">
          <Brand height={46} priority />

          <nav className="flex items-center gap-2">
            {user ? (
              <>
                {user.role === "ADMIN" && (
                  <Link href="/yonetim" className="btn btn-ghost px-3 py-2 text-sm">
                    Yönetim
                  </Link>
                )}
                <Link href="/sepet" className="btn btn-ghost px-3 py-2 text-sm">
                  Sepet
                  {cartCount > 0 && (
                    <span className="bg-flame-500 spec ml-1 rounded-full px-1.5 py-0.5 text-[11px] text-white">
                      {cartCount}
                    </span>
                  )}
                </Link>
                <Link href="/hesabim" className="btn btn-ink px-3 py-2 text-sm">
                  Hesabım
                </Link>
              </>
            ) : (
              <>
                <Link href="/giris" className="btn btn-ghost px-3 py-2 text-sm">
                  Giriş
                </Link>
                <Link href="/kayit" className="btn btn-primary px-3 py-2 text-sm">
                  Kayıt ol
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-line mt-16 border-t py-10">
        <div className="shell flex flex-wrap justify-between gap-8">
          <div>
            <Brand href={null} height={52} />
            <p className="text-ink-muted mt-2 text-sm">
              {legalName ?? "Kurumsal yaka ipi ve kart baskısı"}
            </p>
            {whatsapp && (
              <a
                href={`https://wa.me/${whatsapp.replace(/\D/g, "")}`}
                target="_blank"
                rel="noreferrer"
                className="text-flame-600 spec mt-2 inline-block text-sm hover:underline"
              >
                WhatsApp: {whatsapp}
              </a>
            )}
          </div>

          {pages.length > 0 && (
            <nav className="text-sm">
              <p className="text-ink-muted mb-2 text-xs tracking-wide uppercase">Bilgi</p>
              <ul className="space-y-1.5">
                {pages.map((page) => (
                  <li key={page.slug}>
                    <Link href={`/${page.slug}`} className="text-ink-soft hover:underline">
                      {page.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>

        <div className="shell text-ink-muted mt-8 text-sm">
          © {new Date().getFullYear()} {legalName ?? BRAND_NAME}
        </div>
      </footer>
    </>
  );
}
