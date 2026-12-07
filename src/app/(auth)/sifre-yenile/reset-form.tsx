"use client";

import Link from "next/link";
import { useActionState } from "react";

import { resetPasswordAction, type FormState } from "../actions";

const initialState: FormState = {};

export function ResetPasswordForm({ email, token }: { email: string; token: string }) {
  const [state, formAction, pending] = useActionState(resetPasswordAction, initialState);

  return (
    <form action={formAction} className="mt-6 space-y-4">
      <input type="hidden" name="email" value={email} />
      <input type="hidden" name="token" value={token} />
      {/* Şifre yöneticileri yeni şifreyi doğru hesaba kaydetsin */}
      <input type="hidden" name="username" autoComplete="username" value={email} readOnly />

      <div>
        <label className="field-label" htmlFor="password">
          Yeni şifre
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          className="field"
        />
      </div>

      <div>
        <label className="field-label" htmlFor="passwordRepeat">
          Yeni şifre (tekrar)
        </label>
        <input
          id="passwordRepeat"
          name="passwordRepeat"
          type="password"
          autoComplete="new-password"
          minLength={8}
          required
          className="field"
        />
      </div>

      {state.error && (
        <div className="border-flame-100 bg-flame-50 text-flame-700 rounded-[6px] border px-3 py-2 text-sm">
          <p>{state.error}</p>
          <Link href="/sifremi-unuttum" className="mt-1 inline-block font-medium underline">
            Yeni bağlantı iste
          </Link>
        </div>
      )}

      <button type="submit" className="btn btn-primary w-full" disabled={pending}>
        {pending ? "Kaydediliyor…" : "Şifreyi kaydet"}
      </button>
    </form>
  );
}
