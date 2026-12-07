import Link from "next/link";

import { ForgotPasswordForm } from "./forgot-form";

export const metadata = { title: "Şifremi unuttum", robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <div className="panel px-6 py-7">
      <h1 className="text-xl font-bold">Şifrenizi mi unuttunuz?</h1>
      <p className="text-ink-muted mt-1 text-sm">
        Hesabınıza kayıtlı e-posta adresini yazın; şifrenizi yenilemeniz için bir bağlantı
        gönderelim.
      </p>

      <ForgotPasswordForm />

      <p className="text-ink-soft mt-5 text-center text-sm">
        Şifrenizi hatırladınız mı?{" "}
        <Link href="/giris" className="text-flame-600 font-medium hover:underline">
          Giriş yapın
        </Link>
      </p>
    </div>
  );
}
