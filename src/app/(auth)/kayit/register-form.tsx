"use client";

import { useActionState, useState } from "react";

import { registerAction, type FormState } from "../actions";
import { BotTrap } from "@/components/bot-trap";

const initialState: FormState = {};

export function RegisterForm({ renderedAt }: { renderedAt: number }) {
  // Beklenti %99 kurumsal olduğu için varsayılan kurumsal
  const [accountType, setAccountType] = useState<"CORPORATE" | "INDIVIDUAL">("CORPORATE");
  const [state, formAction, pending] = useActionState(registerAction, initialState);

  return (
    <form action={formAction} className="mt-6 space-y-4">
      <BotTrap renderedAt={renderedAt} />
      <fieldset>
        <legend className="field-label">Hesap tipi</legend>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { value: "CORPORATE", label: "Kurumsal" },
              { value: "INDIVIDUAL", label: "Bireysel" },
            ] as const
          ).map((option) => (
            <label
              key={option.value}
              className={`cursor-pointer rounded-[6px] border px-3 py-2.5 text-center text-sm transition-colors ${
                accountType === option.value
                  ? "border-flame-500 bg-flame-50 text-flame-700 font-medium"
                  : "border-line bg-paper-raised text-ink-soft hover:border-ink-muted"
              }`}
            >
              <input
                type="radio"
                name="accountType"
                value={option.value}
                checked={accountType === option.value}
                onChange={() => setAccountType(option.value)}
                className="sr-only"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label className="field-label" htmlFor="name">
          Ad soyad
        </label>
        <input id="name" name="name" required className="field" autoComplete="name" />
      </div>

      {accountType === "CORPORATE" && (
        <div className="border-line-soft bg-paper space-y-4 rounded-[6px] border px-3 py-3">
          <div>
            <label className="field-label" htmlFor="companyName">
              Firma ünvanı
            </label>
            <input id="companyName" name="companyName" required className="field" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor="taxOffice">
                Vergi dairesi
              </label>
              <input id="taxOffice" name="taxOffice" required className="field" />
            </div>
            <div>
              <label className="field-label" htmlFor="taxNumber">
                Vergi no
              </label>
              <input
                id="taxNumber"
                name="taxNumber"
                required
                className="field spec"
                inputMode="numeric"
              />
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="field-label" htmlFor="email">
            E-posta
          </label>
          <input
            id="email"
            name="email"
            type="email"
            required
            className="field"
            autoComplete="email"
          />
        </div>
        <div>
          <label className="field-label" htmlFor="phone">
            Telefon
          </label>
          <input
            id="phone"
            name="phone"
            type="tel"
            required
            className="field spec"
            autoComplete="tel"
            placeholder="0555 000 00 00"
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="field-label" htmlFor="password">
            Şifre
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            minLength={8}
            className="field"
            autoComplete="new-password"
          />
        </div>
        <div>
          <label className="field-label" htmlFor="passwordRepeat">
            Şifre tekrar
          </label>
          <input
            id="passwordRepeat"
            name="passwordRepeat"
            type="password"
            required
            minLength={8}
            className="field"
            autoComplete="new-password"
          />
        </div>
      </div>

      {state.error && (
        <p className="border-flame-100 bg-flame-50 text-flame-700 rounded-[6px] border px-3 py-2 text-sm">
          {state.error}
        </p>
      )}
      {state.success && (
        <p className="border-sage-500/25 bg-sage-50 text-sage-600 rounded-[6px] border px-3 py-2 text-sm">
          {state.success}
        </p>
      )}

      <button type="submit" className="btn btn-primary w-full" disabled={pending}>
        {pending ? "Hesap oluşturuluyor…" : "Hesap oluştur"}
      </button>
    </form>
  );
}
