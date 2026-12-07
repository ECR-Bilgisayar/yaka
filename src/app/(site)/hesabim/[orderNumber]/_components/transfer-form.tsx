"use client";

import { useState, useTransition } from "react";

import { FileUpload, formatBytes, type UploadedFile } from "@/components/file-upload";
import { declareTransfer } from "../actions";

/** Bugünün tarihi — yerel saatle YYYY-MM-DD */
function today() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

export function TransferForm({
  orderNumber,
  grandTotal,
  defaultSender,
}: {
  orderNumber: string;
  grandTotal: number;
  defaultSender: string;
}) {
  const [senderName, setSenderName] = useState(defaultSender);
  const [bankName, setBankName] = useState("");
  const [amount, setAmount] = useState(grandTotal.toFixed(2).replace(".", ","));
  const [transferDate, setTransferDate] = useState(today);
  const [receipt, setReceipt] = useState<UploadedFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await declareTransfer({
        orderNumber,
        senderName,
        bankName,
        // "1.710,50" → 1710.50
        amount: amount.replace(/\./g, "").replace(",", "."),
        transferDate,
        receiptUploadId: receipt?.id,
      });
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="field-label" htmlFor="senderName">
            Gönderen (hesap sahibi)
          </label>
          <input
            id="senderName"
            className="field"
            value={senderName}
            onChange={(event) => setSenderName(event.target.value)}
            required
          />
        </div>
        <div>
          <label className="field-label" htmlFor="bankName">
            Gönderdiğiniz banka
          </label>
          <input
            id="bankName"
            className="field"
            value={bankName}
            onChange={(event) => setBankName(event.target.value)}
            placeholder="Örn. İş Bankası"
            required
          />
        </div>
        <div>
          <label className="field-label" htmlFor="amount">
            Tutar (₺)
          </label>
          <input
            id="amount"
            className="field spec"
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            required
          />
        </div>
        <div>
          <label className="field-label" htmlFor="transferDate">
            Havale tarihi
          </label>
          <input
            id="transferDate"
            type="date"
            className="field spec"
            value={transferDate}
            max={today()}
            onChange={(event) => setTransferDate(event.target.value)}
            required
          />
        </div>
      </div>

      <div>
        <p className="field-label">Dekont (isteğe bağlı)</p>
        {receipt ? (
          <div className="border-line flex items-center justify-between gap-3 rounded-[6px] border px-3 py-2 text-sm">
            <span className="truncate">
              {receipt.originalName}{" "}
              <span className="text-ink-muted spec">· {formatBytes(receipt.sizeBytes)}</span>
            </span>
            <button
              type="button"
              className="text-ink-muted shrink-0 hover:underline"
              onClick={() => setReceipt(null)}
            >
              Kaldır
            </button>
          </div>
        ) : (
          <FileUpload
            kind="RECEIPT"
            accept=".pdf,.png,.jpg,.jpeg"
            label="Dekont yükle (PDF, PNG, JPG)"
            onUploaded={setReceipt}
          />
        )}
      </div>

      {error && (
        <p className="border-flame-100 bg-flame-50 text-flame-700 rounded-[6px] border px-3 py-2 text-sm">
          {error}
        </p>
      )}

      <button type="submit" className="btn btn-primary" disabled={pending}>
        {pending ? "Gönderiliyor…" : "Havaleyi bildir"}
      </button>
    </form>
  );
}
