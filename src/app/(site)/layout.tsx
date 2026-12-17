import Link from "next/link";

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { loadSettings, readText } from "@/lib/settings";
import { getCartCount } from "@/lib/cart";
import { Brand, BRAND_NAME, OperatorLogo } from "@/components/brand";
import { CookieNotice, CookiePreferencesButton } from "@/components/cookie-notice";
import { Analytics } from "@/components/analytics";
import { SiteMenu } from "@/components/site-menu";
import { sanitizeIds } from "@/lib/analytics";
import { logoutAction } from "@/app/(auth)/actions";
import { OPERATOR_NAME, SITE_DOMAIN, SITE_NAME, jsonLd, siteUrl } from "@/lib/site";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [user, pages, settings, landings] = await Promise.all([
    getCurrentUser(),
    prisma.sitePage.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
      select: { slug: true, title: true, group: true, showInMenu: true },
    }),
    loadSettings([
      "whatsapp_number",
      "company_legal_name",
      "company_address",
      "contact_email",
      "contact_phone",
      "ga_measurement_id",
      "google_ads_id",
    ]),
    prisma.landingPage.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      select: { slug: true, heading: true },
      take: 8,
    }),
  ]);

  const whatsapp = readText(settings, "whatsapp_number");
  const legalName = readText(settings, "company_legal_name");
  const address = readText(settings, "company_address");
  const contactEmail = readText(settings, "contact_email");
  const contactPhone = readText(settings, "contact_phone");
  const cartCount = user ? await getCartCount(user.id) : 0;
  const cookiePolicy = pages.find((page) => page.slug === "cerez-politikasi");
  const menuLinks = [
    { href: "/#urunler", label: "Ürünler" },
    ...pages
      .filter((page) => page.showInMenu)
      .map((page) => ({ href: `/${page.slug}`, label: page.title })),
  ];
  const footerGroups = [
    { title: "Kurumsal", pages: pages.filter((page) => page.group === "CORPORATE") },
    { title: "Yardım", pages: pages.filter((page) => page.group === "HELP") },
    { title: "Yasal", pages: pages.filter((page) => page.group === "LEGAL") },
  ].filter((group) => group.pages.length > 0);
  const analyticsIds = sanitizeIds(
    readText(settings, "ga_measurement_id"),
    readText(settings, "google_ads_id"),
  );
  const analyticsEnabled = Boolean(analyticsIds.ga || analyticsIds.ads);

  // Arama motorları için kurum bilgisi — yalnızca panelde girilmiş alanlar
  const organization = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_NAME,
    url: siteUrl("/"),
    ...(legalName ? { legalName } : {}),
    ...(contactEmail ? { email: contactEmail } : {}),
    ...(contactPhone || whatsapp ? { telephone: contactPhone ?? whatsapp } : {}),
    ...(address
      ? { address: { "@type": "PostalAddress", streetAddress: address, addressCountry: "TR" } }
      : {}),
    parentOrganization: { "@type": "Organization", name: OPERATOR_NAME },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(organization) }}
      />
      <header className="border-line bg-paper/90 sticky top-0 z-30 border-b backdrop-blur">
        <div className="shell relative flex h-20 items-center justify-between gap-2 sm:gap-4">
          <Brand height={46} priority />

          <SiteMenu
            links={menuLinks}
            mobileExtra={
              user
                ? user.role === "ADMIN"
                  ? [{ href: "/yonetim", label: "Yönetim paneli" }]
                  : []
                : [{ href: "/kayit", label: "Kayıt ol" }]
            }
          />

          <nav className="flex shrink-0 items-center gap-2" aria-label="Hesap">
            {user ? (
              <>
                {user.role === "ADMIN" && (
                  <Link
                    href="/yonetim"
                    className="btn btn-ghost hidden px-3 py-2 text-sm sm:inline-flex"
                  >
                    Yönetim
                  </Link>
                )}
                <Link href="/sepet" className="btn btn-ghost px-3 py-2 text-sm whitespace-nowrap">
                  Sepet
                  {cartCount > 0 && (
                    <span className="bg-flame-500 spec ml-1 rounded-full px-1.5 py-0.5 text-[11px] text-white">
                      {cartCount}
                    </span>
                  )}
                </Link>
                <Link href="/hesabim" className="btn btn-ink px-3 py-2 text-sm whitespace-nowrap">
                  Hesabım
                </Link>
                <form action={logoutAction}>
                  <button type="submit" className="btn btn-ghost px-3 py-2 text-sm">
                    Çıkış yap
                  </button>
                </form>
              </>
            ) : (
              <>
                <Link href="/giris" className="btn btn-ghost px-3 py-2 text-sm whitespace-nowrap">
                  Giriş
                </Link>
                <Link
                  href="/kayit"
                  className="btn btn-primary hidden px-3 py-2 text-sm whitespace-nowrap sm:inline-flex"
                >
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
            <p className="text-ink-muted mt-2 text-sm">Kurumsal logolu yaka ipi ve kart baskısı</p>
            {contactPhone && (
              <a
                href={`tel:${contactPhone.replace(/[^\d+]/g, "")}`}
                className="text-ink-soft spec mt-2 block text-sm hover:underline"
              >
                {contactPhone}
              </a>
            )}
            {contactEmail && (
              <a
                href={`mailto:${contactEmail}`}
                className="text-ink-soft mt-1 block text-sm hover:underline"
              >
                {contactEmail}
              </a>
            )}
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

          {landings.length > 0 && (
            <nav className="text-sm" aria-label="Yaka ipi rehberi">
              <p className="text-ink-muted mb-2 text-xs tracking-wide uppercase">Yaka ipi</p>
              <ul className="space-y-1.5">
                {landings.map((page) => (
                  <li key={page.slug}>
                    <Link href={`/${page.slug}`} className="text-ink-soft hover:underline">
                      {page.heading}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}

          {footerGroups.map((group) => (
            <nav key={group.title} className="text-sm" aria-label={group.title}>
              <p className="text-ink-muted mb-2 text-xs tracking-wide uppercase">{group.title}</p>
              <ul className="space-y-1.5">
                {group.pages.map((page) => (
                  <li key={page.slug}>
                    <Link href={`/${page.slug}`} className="text-ink-soft hover:underline">
                      {page.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="shell mt-8">
          <div className="border-line text-ink-muted flex flex-wrap items-center justify-between gap-4 border-t pt-6 text-sm">
            <div>
              <p>
                © {new Date().getFullYear()} {BRAND_NAME}
                {legalName ? ` · ${legalName}` : ""}
              </p>
              {address && <p className="mt-1 max-w-xl text-xs">{address}</p>}
              <CookiePreferencesButton className="mt-1 text-xs underline-offset-2 hover:underline" />
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span>
                {SITE_DOMAIN} bir {OPERATOR_NAME} kuruluşudur
              </span>
              <OperatorLogo height={24} />
            </div>
          </div>
        </div>
      </footer>

      <CookieNotice
        policyHref={cookiePolicy ? `/${cookiePolicy.slug}` : null}
        analyticsEnabled={analyticsEnabled}
      />
      {analyticsEnabled && <Analytics ids={analyticsIds} />}
    </>
  );
}
