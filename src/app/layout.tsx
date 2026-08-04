import type { Metadata } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Yaka İpi — Kurumsal Yaka İpi ve Kart Baskısı",
    template: "%s · Yaka İpi",
  },
  description:
    "Kendi tasarımınızla 50 adetten başlayan kurumsal yaka ipi, PVC ve ofset kart üretimi. Şablonu indirin, tasarımınızı yükleyin, onaylayın; biz üretip teslim edelim.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="tr"
      className={`${inter.variable} ${spaceGrotesk.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
