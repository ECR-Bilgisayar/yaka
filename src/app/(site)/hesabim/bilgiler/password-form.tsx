"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { changePassword } from "./actions";

export function PasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const [form, setForm] = useState({ current: "", next: "", repeat: "" });
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  if (!hasPassword) {
    return (
      <section className="panel px-5 py-5">
        <h3 className="text-lg">Şifre</h3>
        <p className="text-ink-soft mt-2 text-sm">
          Hesabınızın henüz şifresi yok.{" "}
          <Link href="/sifremi-unuttum" className="text-flame-600 underline">
            Şifre belirleme bağlantısı isteyin
          </Link>
          .
        </p>
      </section>
    );
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    startTransition(async () => {
      const result = await changePassword(form);
      if (result.ok) setForm({ current: "", next: "", repeat: "" });
      setMessage(
        result.ok ? { tone: "ok", text: result.message } : { tone: "error", text: result.error },
      );
    });
  }

  const field = (key: keyof typeof form, label: string, autoComplete: string) => (
    <div>
      <label className="field-label" htmlFor={`pw-${key}`}>
        {label}
      </label>
      <input
        id={`pw-${key}`}
        type="password"
        className="field"
        value={form[key]}
        onChange={(event) => setForm({ ...form, [key]: event.target.value })}
        autoComplete={autoComplete}
        minLength={key === "current" ? undefined : 8}
        required
      />
    </div>
  );

  return (
    <form onSubmit={submit} className="panel space-y-3 px-5 py-5">
      <h3 className="text-lg">Şifre değiştir</h3>
      {field("current", "Mevcut şifre", "current-password")}
      {field("next", "Yeni şifre", "new-password")}
      {field("repeat", "Yeni şifre (tekrar)", "new-password")}

      {message && (
        <p
          className={`rounded-[6px] border px-3 py-2 text-sm ${
            message.tone === "ok"
              ? "border-sage-500/25 bg-sage-50 text-sage-600"
              : "border-flame-100 bg-flame-50 text-flame-700"
          }`}
        >
          {message.text}
        </p>
      )}

      <button type="submit" className="btn btn-ink w-full" disabled={pending}>
        {pending ? "Kaydediliyor…" : "Şifreyi değiştir"}
      </button>
    </form>
  );
}
