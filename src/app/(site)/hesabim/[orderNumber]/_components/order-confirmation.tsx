"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import type { CorporateBilling } from "@/lib/order-requirements";
import { confirmOrder } from "../actions";

type BillingDraft = Omit<CorporateBilling, "isEInvoice" | "postCode"> & {
  isEInvoice: boolean;
  postCode: string;
};

const FIELDS: Array<{
  key: keyof BillingDraft;
  label: string;
  wide?: boolean;
  inputMode?: "numeric" | "tel";
}> = [
  { key: "companyName", label: "Firma ünvanı", wide: true },
  { key: "taxOffice", label: "Vergi dairesi" },
  { key: "taxNumber", label: "Vergi no / TC kimlik no", inputMode: "numeric" },
  { key: "recipient", label: "Yetkili" },
  { key: "phone", label: "Telefon", inputMode: "tel" },
  { key: "city", label: "İl" },
  { key: "district", label: "İlçe" },
];

/**
 * Tekliften açılan siparişte müşterinin onay adımı. Herkes sözleşmeyi
 * onaylar; kurumsal hesapta fatura bilgileri de bu kutuda girilir.
 * Tamamlanmadan ödeme bildirimi ve baskı onayı açılmaz.
 */
export function OrderConfirmation({
  orderNumber,
  termsHref,
  needsTerms,
  needsBilling,
  defaults,
}: {
  orderNumber: string;
  termsHref: string | null;
  needsTerms: boolean;
  needsBilling: boolean;
  defaults: Partial<BillingDraft>;
}) {
  const [checked, setChecked] = useState(false);
  const [billing, setBilling] = useState<BillingDraft>({
    companyName: "",
    taxOffice: "",
    taxNumber: "",
    isEInvoice: false,
    recipient: "",
    phone: "",
    city: "",
    district: "",
    line: "",
    postCode: "",
    ...defaults,
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const set = <K extends keyof BillingDraft>(key: K, value: BillingDraft[K]) =>
    setBilling((current) => ({ ...current, [key]: value }));

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await confirmOrder({
        orderNumber,
        accepted: checked,
        ...(needsBilling
          ? { billing: { ...billing, postCode: billing.postCode || undefined } }
          : {}),
      });
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <form
      onSubmit={submit}
      className="panel border-flame-500/40 scroll-mt-24 px-5 py-5"
      id="sozlesme"
    >
      <h3 className="text-lg">Siparişinizi onaylayın</h3>
      <p className="text-ink-soft mt-1 text-sm">
        Bu sipariş, görüştüğümüz teklif üzerine sizin adınıza oluşturuldu. Ödeme ve baskı onayı
        adımlarına geçmeden önce kalemleri ve tutarı kontrol edin
        {needsBilling && ", faturanın kesileceği firma bilgilerini girin"}
        {needsTerms && " ve mesafeli satış sözleşmesini onaylayın"}.
      </p>

      {needsBilling && (
        <fieldset className="mt-5">
          <legend className="text-sm font-medium">Fatura bilgileri</legend>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {FIELDS.map((field) => (
              <div key={field.key} className={field.wide ? "sm:col-span-2" : undefined}>
                <label className="field-label" htmlFor={`billing-${field.key}`}>
                  {field.label}
                </label>
                <input
                  id={`billing-${field.key}`}
                  className={`field ${field.inputMode === "numeric" ? "spec" : ""}`}
                  inputMode={field.inputMode}
                  value={String(billing[field.key] ?? "")}
                  onChange={(event) => set(field.key, event.target.value as never)}
                  required
                />
              </div>
            ))}
            <div className="sm:col-span-2">
              <label className="field-label" htmlFor="billing-line">
                Fatura adresi
              </label>
              <textarea
                id="billing-line"
                className="field min-h-20"
                value={billing.line}
                onChange={(event) => set("line", event.target.value)}
                required
              />
            </div>
          </div>
          <label className="text-ink-soft mt-3 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="accent-flame-500 size-4"
              checked={billing.isEInvoice}
              onChange={(event) => set("isEInvoice", event.target.checked)}
            />
            e-Fatura mükellefiyiz
          </label>
        </fieldset>
      )}

      {needsTerms && (
        <label className="text-ink-soft mt-5 flex items-start gap-2.5 text-sm">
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
      )}

      {error && (
        <p className="border-flame-100 bg-flame-50 text-flame-700 mt-3 rounded-[6px] border px-3 py-2 text-sm">
          {error}
        </p>
      )}

      <button
        type="submit"
        className="btn btn-primary mt-4"
        disabled={(needsTerms && !checked) || pending}
      >
        {pending
          ? "Kaydediliyor…"
          : needsTerms
            ? "Siparişi onaylıyorum"
            : "Fatura bilgilerini kaydet"}
      </button>
    </form>
  );
}
