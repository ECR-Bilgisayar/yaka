"use client";

import { useState, useTransition } from "react";

import { FileUpload, type UploadedFile } from "@/components/file-upload";
import { INVOICE_ACCEPT_ATTR } from "@/lib/storage-constants";
import { addInvoice, removeInvoice } from "../actions";

export type InvoiceRow = {
  id: string;
  number: string;
  issuedAt: string;
  note: string | null;
  fileUrl: string;
  fileName: string;
  emailedAt: string | null;
};

/**
 * Fatura: muhasebe programında (DIA) kesilen faturanın PDF'i yüklenir.
 * Müşteri sipariş sayfasından indirir; istenirse e-postayla da gönderilir.
 */
export function InvoicePanel({
  orderId,
  invoices,
  today,
}: {
  orderId: string;
  invoices: InvoiceRow[];
  /** Tarih alanının varsayılanı (YYYY-AA-GG, Türkiye saati) */
  today: string;
}) {
  const [open, setOpen] = useState(invoices.length === 0);
  const [file, setFile] = useState<UploadedFile | null>(null);
  const [number, setNumber] = useState("");
  const [issuedAt, setIssuedAt] = useState(today);
  const [note, setNote] = useState("");
  const [notify, setNotify] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!file) return;
    setError(null);
    startTransition(async () => {
      const result = await addInvoice({
        orderId,
        uploadId: file.id,
        number,
        issuedAt,
        note: note || undefined,
        notify,
      });
      if (result.ok) {
        setFile(null);
        setNumber("");
        setNote("");
        setOpen(false);
      } else {
        setError(result.error);
      }
    });
  }

  function remove(invoice: InvoiceRow) {
    if (!window.confirm(`${invoice.number} numaralı fatura siparişten kaldırılsın mı?`)) return;
    startTransition(async () => {
      const result = await removeInvoice({ invoiceId: invoice.id });
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <section className="panel px-4 py-4" id="fatura">
      <h2 className="mb-3 text-base font-semibold">Fatura</h2>

      {invoices.length === 0 ? (
        <p className="text-ink-muted mb-3 text-sm">Henüz fatura yüklenmedi.</p>
      ) : (
        <ul className="mb-3 space-y-2 text-sm">
          {invoices.map((invoice) => (
            <li key={invoice.id} className="border-line-soft rounded-[6px] border px-3 py-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <a
                  href={invoice.fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="spec text-ink font-medium hover:underline"
                >
                  {invoice.number}
                </a>
                <span className="text-ink-muted spec text-xs">{invoice.issuedAt}</span>
              </div>
              {invoice.note && <p className="text-ink-soft text-xs">{invoice.note}</p>}
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-ink-muted">
                  {invoice.emailedAt
                    ? `E-postayla gönderildi · ${invoice.emailedAt}`
                    : "E-posta gönderilmedi"}
                </span>
                <button
                  type="button"
                  className="text-flame-700 hover:underline"
                  onClick={() => remove(invoice)}
                  disabled={pending}
                >
                  Kaldır
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {!open ? (
        <button
          type="button"
          className="text-flame-600 text-sm font-medium"
          onClick={() => setOpen(true)}
        >
          + Fatura ekle
        </button>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          {file ? (
            <p className="bg-paper-sunken flex items-center justify-between gap-2 rounded-[6px] px-3 py-2 text-sm">
              <span className="truncate">{file.originalName}</span>
              <button
                type="button"
                className="text-ink-muted text-xs"
                onClick={() => setFile(null)}
              >
                Değiştir
              </button>
            </p>
          ) : (
            <FileUpload
              kind="INVOICE"
              accept={INVOICE_ACCEPT_ATTR}
              label="Fatura dosyası (PDF, XML)"
              onUploaded={setFile}
            />
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="field-label" htmlFor="invoice-number">
                Fatura no
              </label>
              <input
                id="invoice-number"
                className="field spec"
                value={number}
                onChange={(event) => setNumber(event.target.value)}
                required
              />
            </div>
            <div>
              <label className="field-label" htmlFor="invoice-date">
                Fatura tarihi
              </label>
              <input
                id="invoice-date"
                type="date"
                className="field"
                value={issuedAt}
                onChange={(event) => setIssuedAt(event.target.value)}
                required
              />
            </div>
          </div>
          <div>
            <label className="field-label" htmlFor="invoice-note">
              Açıklama (isteğe bağlı)
            </label>
            <input
              id="invoice-note"
              className="field"
              value={note}
              maxLength={120}
              placeholder="Örn. İade faturası"
              onChange={(event) => setNote(event.target.value)}
            />
          </div>
          <label className="text-ink-soft flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="accent-flame-500 size-4"
              checked={notify}
              onChange={(event) => setNotify(event.target.checked)}
            />
            Müşteriye e-postayla gönder (fatura ekli)
          </label>
          {error && (
            <p className="border-flame-100 bg-flame-50 text-flame-700 rounded-[6px] border px-3 py-2 text-sm">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button type="submit" className="btn btn-primary text-sm" disabled={!file || pending}>
              {pending ? "Kaydediliyor…" : "Faturayı ekle"}
            </button>
            {invoices.length > 0 && (
              <button
                type="button"
                className="btn btn-ghost text-sm"
                onClick={() => setOpen(false)}
              >
                Vazgeç
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
