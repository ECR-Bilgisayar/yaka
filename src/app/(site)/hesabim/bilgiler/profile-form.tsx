"use client";

import { useState, useTransition } from "react";

import { updateProfile } from "./actions";

type Values = {
  name: string;
  phone: string;
  accountType: "INDIVIDUAL" | "CORPORATE";
  company: { companyName: string; taxOffice: string; taxNumber: string; isEInvoice: boolean };
};

export function ProfileForm({ email, values }: { email: string; values: Values }) {
  const [form, setForm] = useState(values);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const setCompany = (key: keyof Values["company"], value: string | boolean) =>
    setForm((current) => ({ ...current, company: { ...current.company, [key]: value } }));

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    startTransition(async () => {
      const result = await updateProfile(
        form.accountType === "CORPORATE"
          ? form
          : { accountType: form.accountType, name: form.name, phone: form.phone },
      );
      setMessage(
        result.ok ? { tone: "ok", text: result.message } : { tone: "error", text: result.error },
      );
    });
  }

  return (
    <form onSubmit={submit} className="panel space-y-5 px-5 py-5">
      <div>
        <h3 className="text-lg">Kişisel bilgiler</h3>
        <p className="text-ink-muted mt-1 text-sm">
          Giriş e-postanız: <span className="text-ink-soft">{email}</span> — değiştirmek için bize
          ulaşın.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="field-label" htmlFor="name">
            Ad soyad
          </label>
          <input
            id="name"
            className="field"
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
            autoComplete="name"
            required
          />
        </div>
        <div>
          <label className="field-label" htmlFor="phone">
            Telefon
          </label>
          <input
            id="phone"
            className="field"
            value={form.phone}
            onChange={(event) => setForm({ ...form, phone: event.target.value })}
            autoComplete="tel"
            inputMode="tel"
            required
          />
        </div>
      </div>

      <fieldset>
        <legend className="field-label">Hesap tipi</legend>
        <div className="mt-1 grid grid-cols-2 gap-2">
          {(
            [
              ["CORPORATE", "Kurumsal"],
              ["INDIVIDUAL", "Bireysel"],
            ] as const
          ).map(([value, label]) => (
            <label
              key={value}
              className={`cursor-pointer rounded-[6px] border px-3 py-2.5 text-center text-sm transition-colors ${
                form.accountType === value
                  ? "border-flame-500 bg-flame-50 text-ink font-medium"
                  : "border-line bg-paper-raised text-ink-soft hover:border-ink-muted"
              }`}
            >
              <input
                type="radio"
                name="accountType"
                value={value}
                className="sr-only"
                checked={form.accountType === value}
                onChange={() => setForm({ ...form, accountType: value })}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      {form.accountType === "CORPORATE" && (
        <fieldset className="space-y-3">
          <legend className="text-sm font-medium">Firma ve fatura bilgileri</legend>
          <div>
            <label className="field-label" htmlFor="companyName">
              Firma ünvanı
            </label>
            <input
              id="companyName"
              className="field"
              value={form.company.companyName}
              onChange={(event) => setCompany("companyName", event.target.value)}
              autoComplete="organization"
              required
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor="taxOffice">
                Vergi dairesi
              </label>
              <input
                id="taxOffice"
                className="field"
                value={form.company.taxOffice}
                onChange={(event) => setCompany("taxOffice", event.target.value)}
                required
              />
            </div>
            <div>
              <label className="field-label" htmlFor="taxNumber">
                Vergi no / TC kimlik no
              </label>
              <input
                id="taxNumber"
                className="field spec"
                inputMode="numeric"
                value={form.company.taxNumber}
                onChange={(event) => setCompany("taxNumber", event.target.value)}
                required
              />
            </div>
          </div>
          <label className="text-ink-soft flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="accent-flame-500 size-4"
              checked={form.company.isEInvoice}
              onChange={(event) => setCompany("isEInvoice", event.target.checked)}
            />
            e-Fatura mükellefiyiz
          </label>
          <p className="text-ink-muted text-xs">
            Bu bilgiler yeni siparişlerinizde kullanılır. Verilmiş siparişlerin fatura bilgileri
            sipariş anındaki haliyle kalır; değişmesi gerekiyorsa bize yazın. Fatura adreslerinizi
            Adreslerim sekmesinden yönetebilirsiniz.
          </p>
        </fieldset>
      )}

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

      <button type="submit" className="btn btn-primary" disabled={pending}>
        {pending ? "Kaydediliyor…" : "Bilgileri kaydet"}
      </button>
    </form>
  );
}
