"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { deleteProduct, createDefaultTiers } from "../actions";

export function ProductRowActions({
  productId,
  productName,
  hasOrders,
  tierCount,
}: {
  productId: string;
  productName: string;
  hasOrders: boolean;
  tierCount: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <>
      {tierCount === 0 && (
        <button
          type="button"
          className="text-flame-600 text-sm hover:underline"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await createDefaultTiers(productId);
              if (result.ok) router.refresh();
              else setError(result.error);
            })
          }
        >
          Kademe oluştur
        </button>
      )}

      <button
        type="button"
        className="text-flame-600 text-sm hover:underline disabled:opacity-40"
        disabled={pending || hasOrders}
        title={hasOrders ? "Siparişi olan ürün silinemez" : undefined}
        onClick={() => {
          if (!confirm(`"${productName}" silinsin mi? Bu işlem geri alınamaz.`)) return;
          startTransition(async () => {
            const result = await deleteProduct(productId);
            if (result.ok) router.refresh();
            else setError(result.error);
          });
        }}
      >
        Sil
      </button>

      {error && <span className="text-flame-600 text-xs">{error}</span>}
    </>
  );
}
