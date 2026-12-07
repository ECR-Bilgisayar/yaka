"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { acceptTerms } from "../actions";

/**
 * Tekliften açılan siparişte mesafeli satış sözleşmesi onayı.
 * Onay verilmeden havale bildirimi ve baskı onayı yapılamaz.
 */
export function TermsAcceptance({
  orderNumber,
  termsHref,
}: {
  orderNumber: string;
  termsHref: string | null;
}) {
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await acceptTerms({ orderNumber, accepted: checked });
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <section className="panel border-flame-500/40 scroll-mt-24 px-5 py-5" id="sozlesme">
      <h3 className="text-lg">Siparişinizi onaylayın</h3>
      <p className="text-ink-soft mt-1 text-sm">
        Bu sipariş, görüştüğümüz teklif üzerine sizin adınıza oluşturuldu. Ödeme ve baskı onayı
        adımlarına geçmeden önce kalemleri ve tutarı kontrol edip mesafeli satış sözleşmesini
        onaylamanız gerekiyor.
      </p>

      <label className="text-ink-soft mt-4 flex items-start gap-2.5 text-sm">
        <input
          type="checkbox"
          className="accent-flame-500 mt-0.5 size-4 shrink-0"
          checked={checked}
          onChange={(event) => setChecked(event.target.checked)}
        />
        <span>
          {termsHref ? (
            <Link href={termsHref} target="_blank" className="text-ink underline">
              Mesafeli satış sözleşmesini
            </Link>
          ) : (
            "Mesafeli satış sözleşmesini"
          )}{" "}
          ve aşağıdaki sipariş özetini okudum, onaylıyorum.
        </span>
      </label>

      {error && (
        <p className="border-flame-100 bg-flame-50 text-flame-700 mt-3 rounded-[6px] border px-3 py-2 text-sm">
          {error}
        </p>
      )}

      <button
        type="button"
        className="btn btn-primary mt-4"
        disabled={!checked || pending}
        onClick={submit}
      >
        {pending ? "Kaydediliyor…" : "Siparişi onaylıyorum"}
      </button>
    </section>
  );
}
