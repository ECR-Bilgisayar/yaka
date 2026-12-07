"use client";

import { useState, useTransition } from "react";

import { answerProof } from "../actions";

/**
 * Müşterinin son onay görselini onayladığı ya da değişiklik istediği kutu.
 * Onay geri alınamaz; bu yüzden kontrol kutusu işaretlenmeden buton açılmaz.
 */
export function ProofReview({ orderNumber, proofId }: { orderNumber: string; proofId: string }) {
  const [mode, setMode] = useState<"idle" | "revise">("idle");
  const [confirmed, setConfirmed] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function send(decision: "approve" | "revise") {
    setError(null);
    startTransition(async () => {
      const result = await answerProof(
        decision === "approve"
          ? { orderNumber, proofId, decision, confirmed }
          : { orderNumber, proofId, decision, note },
      );
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <div className="mt-5 space-y-4">
      {mode === "idle" ? (
        <>
          <label className="text-ink-soft flex items-start gap-2.5 text-sm">
            <input
              type="checkbox"
              className="accent-flame-500 mt-0.5 size-4 shrink-0"
              checked={confirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
            <span>
              Yazımı, renkleri, logo yerleşimini ve ölçüleri kontrol ettim. Onaydan sonra üretime
              geçileceğini ve değişiklik yapılamayacağını biliyorum.
            </span>
          </label>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-primary"
              disabled={!confirmed || pending}
              onClick={() => send("approve")}
            >
              {pending ? "Kaydediliyor…" : "Onaylıyorum, üretime alın"}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={pending}
              onClick={() => setMode("revise")}
            >
              Değişiklik istiyorum
            </button>
          </div>
        </>
      ) : (
        <>
          <div>
            <label className="field-label" htmlFor="revision-note">
              Neyin değişmesini istiyorsunuz?
            </label>
            <textarea
              id="revision-note"
              className="field min-h-28"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Örn. logo biraz daha büyük olsun, telefon numarası 0212… olacak"
              autoFocus
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-primary"
              disabled={pending || note.trim().length < 5}
              onClick={() => send("revise")}
            >
              {pending ? "Gönderiliyor…" : "Değişiklik talebini gönder"}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={pending}
              onClick={() => setMode("idle")}
            >
              Vazgeç
            </button>
          </div>
        </>
      )}

      {error && (
        <p className="border-flame-100 bg-flame-50 text-flame-700 rounded-[6px] border px-3 py-2 text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
