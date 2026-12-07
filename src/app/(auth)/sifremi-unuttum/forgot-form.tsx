"use client";

import { useActionState } from "react";

import { forgotPasswordAction, type FormState } from "../actions";
import { BotTrap } from "@/components/bot-trap";

const initialState: FormState = {};

export function ForgotPasswordForm({ renderedAt }: { renderedAt: number }) {
  const [state, formAction, pending] = useActionState(forgotPasswordAction, initialState);

  if (state.success) {
    return (
      <p className="border-sage-500/25 bg-sage-50 text-sage-600 mt-6 rounded-[6px] border px-3 py-3 text-sm">
        {state.success}
      </p>
    );
  }

  return (
    <form action={formAction} className="mt-6 space-y-4">
      <BotTrap renderedAt={renderedAt} />
      <div>
        <label className="field-label" htmlFor="email">
          E-posta
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          className="field"
          placeholder="ornek@firma.com"
        />
      </div>

      {state.error && (
        <p className="border-flame-100 bg-flame-50 text-flame-700 rounded-[6px] border px-3 py-2 text-sm">
          {state.error}
        </p>
      )}

      <button type="submit" className="btn btn-primary w-full" disabled={pending}>
        {pending ? "Gönderiliyor…" : "Yenileme bağlantısı gönder"}
      </button>
    </form>
  );
}
