import type { Metadata } from "next";
import { Fraunces, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

/**
 * Tipografi üçlüsü:
 *   Fraunces   — yüksek kontrastlı değişken serif. Başlıklarda editoryal,
 *                pahalı bir ton veriyor; jenerik startup sans'ından ayrışıyor.
 *   Geist      — arayüz ve gövde. Nötr, form yoğun ekranlarda okunaklı.
 *   Geist Mono — ölçü, adet, fiyat. Hizalı rakam teknik-spec hissi kuruyor.
 */
const fraunces = Fraunces({
  variable: "--font-display",
  subsets: ["latin", "latin-ext"],
  axes: ["SOFT", "WONK", "opsz"],
  display: "swap",
});

const geist = Geist({
  variable: "--font-sans",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-mono",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "ECR Etkinlik Bilgisayar — Kurumsal Yaka İpi ve Kart Baskısı",
    template: "%s · ECR Etkinlik Bilgisayar",
  },
  description:
    "Kendi tasarımınızla 50 adetten başlayan kurumsal yaka ipi, PVC ve ofset kart üretimi. Şablonu indirin, tasarımınızı yükleyin, onaylayın; biz üretip teslim edelim.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="tr"
      className={`${fraunces.variable} ${geist.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
