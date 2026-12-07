"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { QUOTE_STATUS_LABEL } from "@/lib/order-status";
import type { QuoteStatus } from "@/generated/prisma/enums";
import { sendQuoteOffer, updateQuote } from "../actions";

export type QuoteRow = {
  id: string;
  name: string;
  companyName: string | null;
  email: string;
  phone: string;
  quantity: number | null;
  message: string | null;
  status: QuoteStatus;
  adminNote: string | null;
  createdAt: string;
  /** Aynı e-postayla kayıtlı müşteri varsa */
  customer: { orders: number } | null;
  /** Siparişe çevrildiyse */
  order: { id: string; orderNumber: string } | null;
};

const STATUS_TONE: Record<QuoteStatus, string> = {
  NEW: "border-flame-100 bg-flame-50 text-flame-700",
  CONTACTED: "border-line bg-paper-sunken text-ink-soft",
  QUOTED: "border-amber-line/30 bg-[#fbf3e3] text-amber-line",
  WON: "border-sage-500/25 bg-sage-50 text-sage-600",
  LOST: "border-line-soft bg-paper-sunken text-ink-muted",
};

/** WhatsApp için numarayı uluslararası biçime çevirir (05xx → 905xx) */
function whatsappNumber(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("90")) return digits;
  if (digits.startsWith("0")) return `9${digits}`;
  return `90${digits}`;
}

function offerTemplate(quote: QuoteRow) {
  const quantity = quote.quantity ? `${quote.quantity.toLocaleString("tr-TR")} adet` : "… adet";
  return [
    `Talebiniz için teşekkür ederiz. ${quantity} için fiyat teklifimiz aşağıdadır:`,
    "Ürün: …\nBirim fiyat: … ₺ + KDV\nToplam: … ₺ + KDV",
    "Üretim süresi: baskı onayından sonra … iş günü.\nTeklifimiz … gün geçerlidir.",
  ].join("\n\n");
}

export function QuoteCard({ quote }: { quote: QuoteRow }) {
  const [status, setStatus] = useState<QuoteStatus>(quote.status);
  const [note, setNote] = useState(quote.adminNote ?? "");
  const [offerOpen, setOfferOpen] = useState(false);
  const [offer, setOffer] = useState(() => offerTemplate(quote));
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const dirty = status !== quote.status || note !== (quote.adminNote ?? "");

  function save() {
    setMessage(null);
    startTransition(async () => {
      const result = await updateQuote({ quoteId: quote.id, status, adminNote: note });
      setMessage(
        result.ok ? { tone: "ok", text: "Kaydedildi." } : { tone: "error", text: result.error },
      );
    });
  }

  function sendOffer() {
    setMessage(null);
    startTransition(async () => {
      const result = await sendQuoteOffer({ quoteId: quote.id, message: offer });
      if (result.ok) {
        setOfferOpen(false);
        setMessage({ tone: "ok", text: "Teklif e-postası gönderildi." });
      } else {
        setMessage({ tone: "error", text: result.error });
      }
    });
  }

  return (
    <article className="panel px-4 py-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate font-medium">{quote.companyName ?? quote.name}</h2>
          {quote.companyName && <p className="text-ink-muted truncate text-sm">{quote.name}</p>}
        </div>
        <span className={`badge shrink-0 ${STATUS_TONE[quote.status]}`}>
          {QUOTE_STATUS_LABEL[quote.status]}
        </span>
      </div>

      <dl className="mt-3 space-y-1 text-sm">
        <div className="flex gap-2">
          <dt className="text-ink-muted w-16 shrink-0">E-posta</dt>
          <dd className="truncate">
            <a href={`mailto:${quote.email}`} className="hover:underline">
              {quote.email}
            </a>
            {quote.customer && (
              <Link
                href={`/yonetim/musteriler?ara=${encodeURIComponent(quote.email)}`}
                className="badge border-sage-500/25 bg-sage-50 text-sage-600 ml-2"
              >
                kayıtlı · {quote.customer.orders} sipariş
              </Link>
            )}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-ink-muted w-16 shrink-0">Telefon</dt>
          <dd className="spec flex flex-wrap gap-x-3">
            <a href={`tel:${quote.phone.replace(/[^\d+]/g, "")}`} className="hover:underline">
              {quote.phone}
            </a>
            <a
              href={`https://wa.me/${whatsappNumber(quote.phone)}`}
              target="_blank"
              rel="noreferrer"
              className="text-sage-600 hover:underline"
            >
              WhatsApp
            </a>
          </dd>
        </div>
        {quote.quantity && (
          <div className="flex gap-2">
            <dt className="text-ink-muted w-16 shrink-0">Adet</dt>
            <dd className="spec">{quote.quantity.toLocaleString("tr-TR")}</dd>
          </div>
        )}
      </dl>

      {quote.message && (
        <p className="border-line-soft text-ink-soft mt-3 border-t pt-3 text-sm whitespace-pre-wrap">
          {quote.message}
        </p>
      )}

      <p className="text-ink-muted spec mt-3 text-xs">{quote.createdAt}</p>

      <div className="border-line-soft mt-3 space-y-3 border-t pt-3">
        <div className="grid gap-2 sm:grid-cols-[160px_1fr]">
          <select
            className="field"
            value={status}
            onChange={(event) => setStatus(event.target.value as QuoteStatus)}
            aria-label="Durum"
          >
            {(Object.keys(QUOTE_STATUS_LABEL) as QuoteStatus[]).map((value) => (
              <option key={value} value={value}>
                {QUOTE_STATUS_LABEL[value]}
              </option>
            ))}
          </select>
          <textarea
            className="field min-h-16 text-sm"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="İç not — müşteri görmez"
            aria-label="İç not"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-ink px-3 py-2 text-sm"
            disabled={!dirty || pending}
            onClick={save}
          >
            Kaydet
          </button>
          <button
            type="button"
            className="btn btn-ghost px-3 py-2 text-sm"
            disabled={pending}
            onClick={() => setOfferOpen((open) => !open)}
          >
            {offerOpen ? "Teklifi kapat" : "Teklif e-postası yaz"}
          </button>
          {quote.order ? (
            <Link
              href={`/yonetim/siparisler/${quote.order.id}`}
              className="btn border-sage-500/25 bg-sage-50 text-sage-600 border px-3 py-2 text-sm"
            >
              Sipariş {quote.order.orderNumber} →
            </Link>
          ) : (
            <Link
              href={`/yonetim/teklifler/${quote.id}/siparis`}
              className="btn btn-primary px-3 py-2 text-sm"
            >
              Siparişe çevir
            </Link>
          )}
        </div>

        {offerOpen && (
          <div className="space-y-2">
            <textarea
              className="field min-h-48 text-sm"
              value={offer}
              onChange={(event) => setOffer(event.target.value)}
              aria-label="Teklif metni"
            />
            <p className="text-ink-muted text-xs">
              “Merhaba {quote.name},” ile başlar; sonuna sipariş için hesap açma ya da sipariş verme
              bağlantısı eklenir. Gönderilen metin iç nota tarihiyle kaydedilir.
            </p>
            <button
              type="button"
              className="btn btn-primary px-3 py-2 text-sm"
              disabled={pending || offer.includes("…")}
              onClick={sendOffer}
            >
              {pending ? "Gönderiliyor…" : `${quote.email} adresine gönder`}
            </button>
            {offer.includes("…") && (
              <p className="text-amber-line text-xs">Şablondaki “…” alanlarını doldurun.</p>
            )}
          </div>
        )}

        {message && (
          <p className={`text-sm ${message.tone === "ok" ? "text-sage-600" : "text-flame-600"}`}>
            {message.text}
          </p>
        )}
      </div>
    </article>
  );
}
