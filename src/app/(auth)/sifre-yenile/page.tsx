import Link from "next/link";

import { ResetPasswordForm } from "./reset-form";

export const metadata = { title: "Yeni şifre", robots: { index: false } };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ e?: string; t?: string }>;
}) {
  const { e: email, t: token } = await searchParams;

  if (!email || !token) {
    return (
      <div className="panel px-6 py-7">
        <h1 className="text-xl font-bold">Bağlantı geçersiz</h1>
        <p className="text-ink-muted mt-2 text-sm">
          Şifre yenileme bağlantısı eksik görünüyor. E-postadaki bağlantıyı tam olarak açtığınızdan
          emin olun ya da yeni bir bağlantı isteyin.
        </p>
        <Link href="/sifremi-unuttum" className="btn btn-primary mt-6 w-full">
          Yeni bağlantı iste
        </Link>
      </div>
    );
  }

  return (
    <div className="panel px-6 py-7">
      <h1 className="text-xl font-bold">Yeni şifrenizi belirleyin</h1>
      <p className="text-ink-muted mt-1 text-sm">
        <span className="text-ink-soft">{email}</span> hesabı için en az 8 karakterlik yeni bir
        şifre girin.
      </p>

      <ResetPasswordForm email={email} token={token} />
    </div>
  );
}
