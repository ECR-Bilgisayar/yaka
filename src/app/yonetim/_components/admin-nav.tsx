"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/yonetim", label: "Genel Bakış", exact: true },
  { href: "/yonetim/siparisler", label: "Siparişler" },
  { href: "/yonetim/raporlar", label: "Raporlar" },
  { href: "/yonetim/fiyatlar", label: "Fiyatlar" },
  { href: "/yonetim/urunler", label: "Ürünler" },
  { href: "/yonetim/secenekler", label: "Seçenekler" },
  { href: "/yonetim/icerik", label: "İçerik" },
  { href: "/yonetim/sayfalar", label: "Açılış Sayfaları" },
  { href: "/yonetim/teklifler", label: "Teklif Talepleri" },
  { href: "/yonetim/musteriler", label: "Müşteriler" },
  { href: "/yonetim/ayarlar", label: "Ayarlar" },
];

export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:overflow-visible lg:px-3 lg:pb-6">
      {LINKS.map((link) => {
        const active = link.exact ? pathname === link.href : pathname.startsWith(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-[6px] px-3 py-2 text-sm whitespace-nowrap transition-colors ${
              active
                ? "bg-flame-500 text-white"
                : "text-paper/70 hover:bg-paper/10 hover:text-paper"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
