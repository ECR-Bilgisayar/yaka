import type { Metadata } from "next";

import { Brand } from "@/components/brand";

/** Giriş, kayıt ve şifre sayfaları arama sonuçlarında çıkmasın */
export const metadata: Metadata = {
  robots: { index: false, follow: true },
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-line border-b">
        <div className="shell flex h-20 items-center">
          <Brand height={46} priority />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-5 py-12">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}
