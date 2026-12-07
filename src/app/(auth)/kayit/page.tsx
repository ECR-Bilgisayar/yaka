import Link from "next/link";

import { connection } from "next/server";

import { formRenderedAt } from "@/lib/bot-trap";
import { RegisterForm } from "./register-form";

export const metadata = { title: "Kayıt" };

export default async function RegisterPage() {
  // Her istekte çizilsin: bot tuzağının zaman damgası derleme anı olmasın
  await connection();

  return (
    <div className="panel px-6 py-7">
      <h1 className="text-xl font-bold">Hesap oluşturun</h1>
      <p className="text-ink-muted mt-1 text-sm">
        Kurumsal hesapla fatura bilgileriniz kayıtlı kalır, siparişlerinizi panelden takip
        edersiniz.
      </p>

      <RegisterForm renderedAt={formRenderedAt()} />

      <p className="text-ink-soft mt-5 text-center text-sm">
        Zaten hesabınız var mı?{" "}
        <Link href="/giris" className="text-flame-600 font-medium hover:underline">
          Giriş yapın
        </Link>
      </p>
    </div>
  );
}
