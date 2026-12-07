"use client";

import { useState, useTransition } from "react";

import { addShipment } from "../actions";

export type ShipmentRow = {
  id: string;
  carrier: string;
  trackingNumber: string | null;
  trackingUrl: string | null;
  shippedAt: string | null;
};

export function ShipmentPanel({
  orderId,
  canShip,
  isShipped,
  defaultCarrier,
  shipments,
}: {
  orderId: string;
  canShip: boolean;
  isShipped: boolean;
  defaultCarrier: string;
  shipments: ShipmentRow[];
}) {
  const [carrier, setCarrier] = useState(defaultCarrier);
  const [trackingNumber, setTrackingNumber] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");
  const [note, setNote] = useState("");
  const [open, setOpen] = useState(!isShipped);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!canShip && shipments.length === 0) return null;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await addShipment({ orderId, carrier, trackingNumber, trackingUrl, note });
      if (result.ok) {
        setTrackingNumber("");
        setTrackingUrl("");
        setNote("");
        setOpen(false);
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <section className="panel px-4 py-4">
      <h2 className="mb-3 text-base font-semibold">Kargo</h2>

      {shipments.length > 0 && (
        <ul className="mb-3 space-y-2 text-sm">
          {shipments.map((shipment) => (
            <li key={shipment.id}>
              <span className="font-medium">{shipment.carrier}</span>
              {shipment.trackingNumber && (
                <span className="spec"> · {shipment.trackingNumber}</span>
              )}
              {shipment.trackingUrl && (
                <a
                  href={shipment.trackingUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-flame-600 ml-2 underline"
                >
                  takip
                </a>
              )}
              {shipment.shippedAt && (
                <p className="text-ink-muted spec text-xs">{shipment.shippedAt}</p>
              )}
            </li>
          ))}
        </ul>
      )}

      {canShip &&
        (open ? (
          <form onSubmit={submit} className="space-y-3">
            <div>
              <label className="field-label" htmlFor="carrier">
                Kargo firması
              </label>
              <input
                id="carrier"
                className="field"
                value={carrier}
                onChange={(event) => setCarrier(event.target.value)}
                required
              />
            </div>
            <div>
              <label className="field-label" htmlFor="trackingNumber">
                Takip numarası
              </label>
              <input
                id="trackingNumber"
                className="field spec"
                value={trackingNumber}
                onChange={(event) => setTrackingNumber(event.target.value)}
              />
            </div>
            <div>
              <label className="field-label" htmlFor="trackingUrl">
                Takip bağlantısı (isteğe bağlı)
              </label>
              <input
                id="trackingUrl"
                type="url"
                className="field"
                value={trackingUrl}
                onChange={(event) => setTrackingUrl(event.target.value)}
                placeholder="https://…"
              />
            </div>
            <div>
              <label className="field-label" htmlFor="shipNote">
                Müşteriye not (isteğe bağlı)
              </label>
              <input
                id="shipNote"
                className="field"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Örn. 3 koli halinde gönderildi"
              />
            </div>

            {error && <p className="text-flame-600 text-sm">{error}</p>}

            <button type="submit" className="btn btn-ink w-full" disabled={pending}>
              {pending ? "Kaydediliyor…" : isShipped ? "Koliyi ekle" : "Kargoya verildi"}
            </button>
            <p className="text-ink-muted text-xs">Müşteriye takip bilgisiyle e-posta gider.</p>
          </form>
        ) : (
          <button
            type="button"
            className="btn btn-ghost w-full text-sm"
            onClick={() => setOpen(true)}
          >
            + Ek koli gir
          </button>
        ))}
    </section>
  );
}
