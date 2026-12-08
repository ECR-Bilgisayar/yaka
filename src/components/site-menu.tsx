"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

export type MenuLink = { href: string; label: string };

/** Üst menü: geniş ekranda satır, dar ekranda açılır liste */
export function SiteMenu({
  links,
  mobileExtra = [],
}: {
  links: MenuLink[];
  /** Yalnızca dar ekranda menüye eklenenler (ör. üst çubuğa sığmayan "Kayıt ol") */
  mobileExtra?: MenuLink[];
}) {
  const pathname = usePathname();
  const [openOn, setOpenOn] = useState<string | null>(null);
  // Sayfa değişince menü kendiliğinden kapanır (açıldığı adres kaydedilir)
  const open = openOn === pathname;

  if (links.length === 0) return null;

  return (
    <>
      <nav aria-label="Ana menü" className="hidden items-center gap-1 lg:flex">
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            aria-current={pathname === link.href ? "page" : undefined}
            className="text-ink-soft hover:text-ink rounded-[6px] px-3 py-2 text-sm aria-[current=page]:font-medium aria-[current=page]:text-ink"
          >
            {link.label}
          </Link>
        ))}
      </nav>

      <div className="lg:hidden">
        <button
          type="button"
          className="btn btn-ghost h-10 w-10 p-0 text-lg"
          aria-label="Menü"
          aria-expanded={open}
          aria-controls="mobil-menu"
          onClick={() => setOpenOn(open ? null : pathname)}
        >
          <span aria-hidden>{open ? "×" : "☰"}</span>
        </button>
        {open && (
          <nav
            id="mobil-menu"
            aria-label="Ana menü"
            className="border-line bg-paper absolute inset-x-0 top-full border-b shadow-sm"
          >
            <ul className="shell divide-line-soft divide-y py-2">
              {[...links, ...mobileExtra].map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="text-ink block py-3 text-base">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </>
  );
}
