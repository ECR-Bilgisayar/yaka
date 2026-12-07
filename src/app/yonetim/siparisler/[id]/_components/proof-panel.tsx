"use client";

import { useState, useTransition } from "react";

import { FileUpload, type UploadedFile } from "@/components/file-upload";
import { sendProof } from "../actions";

export type ProofRow = {
  id: string;
  version: number;
  statusLabel: string;
  isSuperseded: boolean;
  isOverdue: boolean;
  /** Süre dolunca müşteriye hatırlatma gitti mi */
  remindedAt: string | null;
  sentAt: string;
  expiresAt: string | null;
  adminNote: string | null;
  customerNote: string | null;
  fileUrl: string;
  fileName: string;
  itemName: string | null;
};

export function ProofPanel({
  orderId,
  canSend,
  items,
  proofs,
}: {
  orderId: string;
  canSend: boolean;
  items: Array<{ id: string; name: string }>;
  proofs: ProofRow[];
}) {
  const [file, setFile] = useState<UploadedFile | null>(null);
  const [itemId, setItemId] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!file) return;
    setError(null);
    startTransition(async () => {
      const result = await sendProof({
        orderId,
        uploadId: file.id,
        orderItemId: itemId || undefined,
        note,
      });
      if (result.ok) {
        setFile(null);
        setNote("");
        setItemId("");
      } else {
        setError(result.error);
      }
    });
  }

  if (!canSend && proofs.length === 0) return null;

  return (
    <section className="panel overflow-hidden">
      <h2 className="border-line border-b px-4 py-3 text-base font-semibold">Baskı öncesi onay</h2>

      {proofs.length > 0 && (
        <ul className="divide-line-soft divide-y">
          {proofs.map((proof) => (
            <li key={proof.id} className="px-4 py-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">
                  v{proof.version}
                  {proof.itemName && (
                    <span className="text-ink-muted font-normal"> · {proof.itemName}</span>
                  )}
                </span>
                <div className="flex items-center gap-2">
                  {proof.isOverdue && (
                    <span className="badge text-amber-line">
                      {proof.remindedAt
                        ? `Süre geçti · ${proof.remindedAt} hatırlatıldı`
                        : "Süre geçti"}
                    </span>
                  )}
                  <span className="badge">
                    {proof.isSuperseded ? "Yerine yenisi gönderildi" : proof.statusLabel}
                  </span>
                  <a
                    href={proof.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-flame-600 hover:underline"
                  >
                    {proof.fileName}
                  </a>
                </div>
              </div>
              <p className="text-ink-muted spec mt-0.5 text-xs">
                {proof.sentAt}
                {proof.expiresAt && ` · son gün ${proof.expiresAt}`}
              </p>
              {proof.adminNote && (
                <p className="text-ink-soft mt-1 text-xs">Notumuz: {proof.adminNote}</p>
              )}
              {proof.customerNote && (
                <p className="text-flame-700 mt-1 text-xs">Müşteri: {proof.customerNote}</p>
              )}
            </li>
          ))}
        </ul>
      )}

      {canSend && (
        <form onSubmit={submit} className="border-line space-y-3 border-t px-4 py-4">
          <p className="text-sm font-medium">
            {proofs.length > 0 ? "Yeni sürüm gönder" : "Onay görselini gönder"}
          </p>

          {file ? (
            <div className="border-line flex items-center justify-between gap-3 rounded-[6px] border px-3 py-2 text-sm">
              <span className="truncate">{file.originalName}</span>
              <button
                type="button"
                className="text-ink-muted hover:underline"
                onClick={() => setFile(null)}
              >
                Kaldır
              </button>
            </div>
          ) : (
            <FileUpload
              kind="PROOF"
              accept=".png,.jpg,.jpeg,.pdf"
              label="Görsel yükle (PNG, JPG, PDF)"
              onUploaded={setFile}
            />
          )}

          {items.length > 1 && (
            <div>
              <label className="field-label" htmlFor="proof-item">
                Hangi kalem için?
              </label>
              <select
                id="proof-item"
                className="field"
                value={itemId}
                onChange={(event) => setItemId(event.target.value)}
              >
                <option value="">Tüm sipariş</option>
                {items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="field-label" htmlFor="proof-note">
              Müşteriye not (isteğe bağlı)
            </label>
            <textarea
              id="proof-note"
              className="field min-h-20"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Örn. logonuzu ipin iki yüzüne 3 tekrar olarak yerleştirdik"
            />
          </div>

          {error && <p className="text-flame-600 text-sm">{error}</p>}

          <button type="submit" className="btn btn-primary w-full" disabled={!file || pending}>
            {pending ? "Gönderiliyor…" : "Müşteriye gönder"}
          </button>
          <p className="text-ink-muted text-xs">
            Gönderince sipariş “Onayınız Bekleniyor” durumuna geçer ve müşteriye e-posta gider.
          </p>
        </form>
      )}
    </section>
  );
}
