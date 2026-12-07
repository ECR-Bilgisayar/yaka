"use client";

import { useState, useTransition } from "react";

import { startCardPaymentAction } from "../actions";

/**
 * "Kartla öde" — ödeme sağlayıcısının güvenli sayfasına yönlendirir. Kart
 * bilgisi bu sitede girilmez.
 */
export function CardPayment({
  orderNumber,
  amountLabel,
  providerLabel,
}: {
  orderNumber: string;
  amountLabel: string;
  providerLabel: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function pay() {
    setError(null);
    startTransition(async () => {
      const result = await startCardPaymentAction(orderNumber);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (result.redirect.kind === "redirect") {
        window.location.assign(result.redirect.url);
        return;
      }
      // Sağlayıcı form POST istiyorsa görünmez formla gönderilir
      const form = document.createElement("form");
      form.method = "POST";
      form.action = result.redirect.url;
      for (const [name, value] of Object.entries(result.redirect.fields)) {
        const input = document.createElement("input");
        input.type = "hidden";
        input.name = name;
        input.value = value;
        form.appendChild(input);
      }
      document.body.appendChild(form);
      form.submit();
    });
  }

  return (
    <div className="border-line-soft rounded-[6px] border px-4 py-4">
      <p className="text-ink font-medium">{providerLabel} ile öde</p>
      <p className="text-ink-soft mt-1 text-sm">
        <span className="spec text-ink">{amountLabel}</span> · 3D Secure ile, bankanızın güvenli
        sayfasında. Kart bilgileriniz bu sitede girilmez ve saklanmaz.
      </p>
      {error && (
        <p className="border-flame-100 bg-flame-50 text-flame-700 mt-3 rounded-[6px] border px-3 py-2 text-sm">
          {error}
        </p>
      )}
      <button type="button" className="btn btn-primary mt-3" onClick={pay} disabled={pending}>
        {pending ? "Yönlendiriliyor…" : "Kartla öde"}
      </button>
    </div>
  );
}
