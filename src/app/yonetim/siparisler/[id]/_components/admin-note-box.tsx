"use client";

import { useState, useTransition } from "react";

import { saveAdminNote } from "../actions";

export function AdminNoteBox({
  orderId,
  initialNote,
}: {
  orderId: string;
  initialNote: string;
}) {
  const [note, setNote] = useState(initialNote);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <section className="panel px-4 py-4">
      <h2 className="mb-2 text-base font-semibold">İç not</h2>
      <p className="text-ink-muted mb-2 text-xs">Sadece yönetim görür.</p>
      <textarea
        rows={4}
        className="field resize-y"
        value={note}
        onChange={(event) => {
          setNote(event.target.value);
          setSaved(false);
        }}
      />
      <div className="mt-2 flex items-center justify-between">
        {saved && <span className="text-sage-600 text-sm">Kaydedildi</span>}
        <button
          type="button"
          className="btn btn-ghost ml-auto"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await saveAdminNote({ orderId, adminNote: note });
              if (result.ok) setSaved(true);
            })
          }
        >
          {pending ? "Kaydediliyor…" : "Kaydet"}
        </button>
      </div>
    </section>
  );
}
