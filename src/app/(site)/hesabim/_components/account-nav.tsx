"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/hesabim", label: "Siparişlerim", exact: true },
  { href: "/hesabim/adresler", label: "Adreslerim" },
  { href: "/hesabim/bilgiler", label: "Hesap bilgileri" },
];

export function AccountNav() {
  const pathname = usePathname();

  return (
    <nav className="border-line mt-8 flex gap-1 border-b">
      {LINKS.map((link) => {
        const active = link.exact ? pathname === link.href : pathname.startsWith(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`-mb-px border-b-2 px-3 py-2.5 text-sm transition-colors ${
              active
                ? "border-flame-500 text-ink font-medium"
                : "text-ink-muted hover:text-ink border-transparent"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
