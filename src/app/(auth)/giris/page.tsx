import Link from "next/link";

import { LoginForm } from "./login-form";

export const metadata = { title: "Giriş" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ devam?: string; sifre?: string }>;
}) {
  const { devam, sifre } = await searchParams;

  return (
    <div className="panel px-6 py-7">
      <h1 className="text-xl font-bold">Giriş yapın</h1>
      <p className="text-ink-muted mt-1 text-sm">
        Siparişlerinizi takip edin, önceki tasarımlarınızla tek tıkla yeniden sipariş verin.
      </p>

      {sifre === "yenilendi" && (
        <p className="border-sage-500/25 bg-sage-50 text-sage-600 mt-5 rounded-[6px] border px-3 py-2 text-sm">
          Şifreniz yenilendi. Yeni şifrenizle giriş yapabilirsiniz.
        </p>
      )}

      <LoginForm redirectTo={devam} />

      <p className="mt-4 text-center text-sm">
        <Link href="/sifremi-unuttum" className="text-ink-soft hover:underline">
          Şifremi unuttum
        </Link>
      </p>

      <p className="text-ink-soft mt-5 text-center text-sm">
        Hesabınız yok mu?{" "}
        <Link href="/kayit" className="text-flame-600 font-medium hover:underline">
          Kayıt olun
        </Link>
      </p>
    </div>
  );
}
