"use client";

import { useActionState, useEffect } from "react";

import { track } from "@/lib/analytics";

import { submitQuote, type QuoteFormState } from "./actions";
import { BotTrap } from "@/components/bot-trap";

const initialState: QuoteFormState = {};

export function QuoteForm({ renderedAt }: { renderedAt: number }) {
  const [state, formAction, pending] = useActionState(submitQuote, initialState);

  useEffect(() => {
    if (state.success)
      track({ name: "generate_lead", params: { currency: "TRY", lead_source: "teklif_formu" } });
  }, [state.success]);

  if (state.success) {
    return (
      <div className="py-6 text-center">
        <p className="text-sage-600 text-lg font-medium">Teşekkürler!</p>
        <p className="text-ink-soft mt-2">{state.success}</p>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      <BotTrap renderedAt={renderedAt} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="field-label" htmlFor="name">
            Ad soyad
          </label>
          <input id="name" name="name" required className="field" autoComplete="name" />
        </div>
        <div>
          <label className="field-label" htmlFor="companyName">
            Firma (isteğe bağlı)
          </label>
          <input
            id="companyName"
            name="companyName"
            className="field"
            autoComplete="organization"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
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

      <div>
        <label className="field-label" htmlFor="quantity">
          Tahmini adet
        </label>
        <input
          id="quantity"
          name="quantity"
          type="number"
          min={1}
          className="field spec max-w-40"
          placeholder="1000"
        />
      </div>

      <div>
        <label className="field-label" htmlFor="message">
          İhtiyacınız
        </label>
        <textarea
          id="message"
          name="message"
          rows={5}
          className="field resize-y"
          placeholder="Ürün tipi, ip genişliği, aksesuar, teslim tarihi…"
        />
      </div>

      {state.error && (
        <p className="border-flame-100 bg-flame-50 text-flame-700 rounded-[6px] border px-3 py-2 text-sm">
          {state.error}
        </p>
      )}

      <button type="submit" className="btn btn-primary w-full" disabled={pending}>
        {pending ? "Gönderiliyor…" : "Teklif iste"}
      </button>
    </form>
  );
}
