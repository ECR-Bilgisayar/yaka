"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { formatKurus } from "@/lib/money";
import { formatPrintSize } from "@/lib/measure";
import type { PricedCartItem } from "@/lib/cart";
import { removeCartItem, updateCartItemQuantity } from "../actions";

export function CartItemRow({ item }: { item: PricedCartItem }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [quantity, setQuantity] = useState(item.quantity);
  const [error, setError] = useState<string | null>(null);

  function commit(next: number) {
    const safe = Math.max(item.minQuantity, next);
    setQuantity(safe);
    setError(null);
    startTransition(async () => {
      const result = await updateCartItemQuantity({ itemId: item.id, quantity: safe });
      if (result.ok) router.refresh();
      else setError(result.error);
    });
  }

  return (
    <article className="panel px-5 py-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/urun/${item.productSlug}`} className="text-xl hover:underline">
            {item.productName}
          </Link>
          <p className="text-ink-muted spec mt-1 text-sm">
            {formatPrintSize(item.productKind, item.printWidthMm, item.printHeightMm)}
          </p>
        </div>

        <div className="text-right">
          {item.requiresQuote ? (
            <span className="text-flame-600 text-sm font-medium">Teklife bağlı</span>
          ) : (
            <>
              <p className="spec text-lg font-semibold">{formatKurus(item.lineTotal)}</p>
              <p className="text-ink-muted spec text-xs">
                birim {formatKurus(item.unitPrice)}
                {item.setupTotal > 0 && ` + ${formatKurus(item.setupTotal)} kalıp`}
              </p>
            </>
          )}
        </div>
      </div>

      {item.options.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {item.options.map((option) => (
            <span key={`${option.optionCode}-${option.valueCode}`} className="badge">
              {option.optionLabel}: {option.valueLabel}
            </span>
          ))}
        </div>
      )}

      {item.designUpload && (
        <p className="mt-3 text-sm">
          <span className="text-ink-muted">Tasarım: </span>
          <span>{item.designUpload.originalName}</span>
          {item.designUpload.isValid === false && (
            <span className="text-amber-line ml-2 text-xs">çözünürlük uyarısı</span>
          )}
        </p>
      )}

      {item.customerNote && (
        <p className="text-ink-soft mt-2 text-sm">
          <span className="text-ink-muted">Not: </span>
          {item.customerNote}
        </p>
      )}

      <div className="border-line-soft mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="btn btn-ghost h-10 w-10 p-0 text-lg"
            aria-label="Adet azalt"
            disabled={pending || quantity <= item.minQuantity}
            onClick={() => commit(quantity - item.quantityStep)}
          >
            −
          </button>
          <input
            type="number"
            className="field spec w-24 py-2 text-center"
            value={quantity}
            min={item.minQuantity}
            step={item.quantityStep}
            onChange={(event) => setQuantity(Number(event.target.value) || 0)}
            onBlur={() => commit(quantity)}
            aria-label="Adet"
          />
          <button
            type="button"
            className="btn btn-ghost h-10 w-10 p-0 text-lg"
            aria-label="Adet artır"
            disabled={pending}
            onClick={() => commit(quantity + item.quantityStep)}
          >
            +
          </button>
        </div>

        <button
          type="button"
          className="text-flame-600 text-sm hover:underline"
          disabled={pending}
          onClick={() => {
            if (!confirm(`"${item.productName}" sepetten çıkarılsın mı?`)) return;
            startTransition(async () => {
              const result = await removeCartItem(item.id);
              if (result.ok) router.refresh();
              else setError(result.error);
            });
          }}
        >
          Sepetten çıkar
        </button>
      </div>

      {error && <p className="text-flame-600 mt-2 text-sm">{error}</p>}
    </article>
  );
}
