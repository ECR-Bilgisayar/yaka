"use client";

import { useState, useTransition } from "react";

import { TRANSFER_STATUS_META } from "@/lib/bank";
import { decideTransfer } from "../actions";

export type TransferRow = {
  id: string;
  senderName: string;
  bankName: string;
  amount: number;
  amountLabel: string;
  transferDate: string;
  receiptUrl: string | null;
  status: keyof typeof TRANSFER_STATUS_META;
  adminNote: string | null;
};

export function TransferPanel({
  notices,
  grandTotal,
}: {
  notices: TransferRow[];
  grandTotal: number;
}) {
  return (
    <section className="panel overflow-hidden">
      <h2 className="border-line border-b px-4 py-3 text-base font-semibold">
        Havale bildirimleri
      </h2>
      <div className="divide-line-soft divide-y">
        {notices.map((notice) => (
          <TransferItem key={notice.id} notice={notice} grandTotal={grandTotal} />
        ))}
      </div>
    </section>
  );
}

function TransferItem({ notice, grandTotal }: { notice: TransferRow; grandTotal: number }) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const meta = TRANSFER_STATUS_META[notice.status];
  const mismatch = Math.abs(notice.amount - grandTotal) >= 0.01;

  function decide(decision: "confirm" | "reject") {
    setError(null);
    startTransition(async () => {
      const result = await decideTransfer(
        decision === "confirm"
          ? { noticeId: notice.id, decision }
          : { noticeId: notice.id, decision, reason },
      );
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <div className="px-4 py-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{notice.senderName}</span>
        <div className="flex items-center gap-2">
          <span className="spec">{notice.amountLabel}</span>
          <span className={`badge ${meta.tone}`}>{meta.label}</span>
        </div>
      </div>
      <p className="text-ink-muted mt-0.5 text-xs">
        {notice.bankName} · {notice.transferDate}
        {notice.receiptUrl && (
          <>
            {" · "}
            <a
              href={notice.receiptUrl}
              target="_blank"
              rel="noreferrer"
              className="text-flame-600 underline"
            >
              dekontu aç
            </a>
          </>
        )}
      </p>
      {mismatch && (
        <p className="text-amber-line mt-1 text-xs">Bildirilen tutar sipariş toplamından farklı.</p>
      )}
      {notice.adminNote && <p className="text-ink-muted mt-1 text-xs">Not: {notice.adminNote}</p>}

      {notice.status === "DECLARED" && (
        <div className="mt-3 space-y-2">
          {rejecting ? (
            <>
              <textarea
                className="field min-h-20"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="Müşteriye gidecek açıklama — örn. bu tarihte hesabımıza bu tutarda giriş görünmüyor"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn btn-ink px-3 py-2 text-sm"
                  disabled={pending || reason.trim().length < 3}
                  onClick={() => decide("reject")}
                >
                  Reddet ve bildir
                </button>
                <button
                  type="button"
                  className="btn btn-ghost px-3 py-2 text-sm"
                  onClick={() => setRejecting(false)}
                >
                  Vazgeç
                </button>
              </div>
            </>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                className="btn btn-primary px-3 py-2 text-sm"
                disabled={pending}
                onClick={() => decide("confirm")}
              >
                {pending ? "Kaydediliyor…" : "Hesaba geçti, onayla"}
              </button>
              <button
                type="button"
                className="btn btn-ghost px-3 py-2 text-sm"
                disabled={pending}
                onClick={() => setRejecting(true)}
              >
                Reddet
              </button>
            </div>
          )}
          {error && <p className="text-flame-600 text-sm">{error}</p>}
        </div>
      )}
    </div>
  );
}
