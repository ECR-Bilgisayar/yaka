import Link from "next/link";

import { connection } from "next/server";

import { formRenderedAt } from "@/lib/bot-trap";
import { ForgotPasswordForm } from "./forgot-form";

export const metadata = { title: "Şifremi unuttum", robots: { index: false } };

export default async function ForgotPasswordPage() {
  // Her istekte çizilsin: bot tuzağının zaman damgası derleme anı olmasın
  await connection();

  return (
    <div className="panel px-6 py-7">
      <h1 className="text-xl font-bold">Şifrenizi mi unuttunuz?</h1>
      <p className="text-ink-muted mt-1 text-sm">
        Hesabınıza kayıtlı e-posta adresini yazın; şifrenizi yenilemeniz için bir bağlantı
        gönderelim.
      </p>

      <ForgotPasswordForm renderedAt={formRenderedAt()} />

      <p className="text-ink-soft mt-5 text-center text-sm">
        Şifrenizi hatırladınız mı?{" "}
        <Link href="/giris" className="text-flame-600 font-medium hover:underline">
          Giriş yapın
        </Link>
      </p>
    </div>
  );
}
