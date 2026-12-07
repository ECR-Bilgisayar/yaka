"use client";

import { useState, useTransition } from "react";

import { ORDER_STATUS_META, nextStatuses } from "@/lib/order-status";
import { DEDICATED_TARGETS } from "@/lib/order-workflow";
import type { OrderStatus } from "@/generated/prisma/enums";
import { updateOrderStatus } from "../actions";

export function StatusControl({
  orderId,
  currentStatus,
  proofRequired,
}: {
  orderId: string;
  currentStatus: OrderStatus;
  /** Panel ayarı: kapalıysa ödemesi alınan sipariş doğrudan üretime alınabilir */
  proofRequired: boolean;
}) {
  // Onay görseli ve kargo kendi bölümlerinden yapılır; menüde gösterilmez
  const options = nextStatuses(currentStatus, { proofRequired }).filter(
    (status) => !DEDICATED_TARGETS.includes(status),
  );
  const [status, setStatus] = useState<OrderStatus | "">("");
  const [note, setNote] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (options.length === 0) {
    return (
      <section className="panel px-4 py-4">
        <h2 className="text-base font-semibold">Durum</h2>
        <p className="text-ink-muted mt-1 text-sm">
          Bu sipariş {ORDER_STATUS_META[currentStatus].label.toLowerCase()} durumunda; ilerletilecek
          adım kalmadı.
        </p>
      </section>
    );
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!status) return;
    setError(null);

    startTransition(async () => {
      const result = await updateOrderStatus({ orderId, status, note, isPublic });
      if (result.ok) {
        setStatus("");
        setNote("");
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <section className="panel px-4 py-4">
      <h2 className="mb-3 text-base font-semibold">Durumu ilerlet</h2>
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="field-label" htmlFor="status">
            Yeni durum
          </label>
          <select
            id="status"
            className="field"
            value={status}
            onChange={(event) => setStatus(event.target.value as OrderStatus)}
            required
          >
            <option value="">Seçin…</option>
            {options.map((option) => (
              <option key={option} value={option}>
                {ORDER_STATUS_META[option].label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="field-label" htmlFor="note">
            Not (isteğe bağlı)
          </label>
          <textarea
            id="note"
            rows={3}
            className="field resize-y"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Kargo takip no, gecikme nedeni…"
          />
        </div>

        <label className="text-ink-soft flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="accent-flame-500 size-4"
            checked={isPublic}
            onChange={(event) => setIsPublic(event.target.checked)}
          />
          Müşteri görsün ve e-postayla bilgilendirilsin
        </label>

        {error && <p className="text-flame-600 text-sm">{error}</p>}

        <button type="submit" className="btn btn-ink w-full" disabled={pending || !status}>
          {pending ? "Güncelleniyor…" : "Durumu güncelle"}
        </button>
      </form>
    </section>
  );
}
