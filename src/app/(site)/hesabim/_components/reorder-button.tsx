"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { reorder } from "../actions";

/** Kurumsal müşteri için en değerli buton: aynı tasarımla tek tıkla yeni sipariş */
export function ReorderButton({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  return (
    <>
      {message && <span className="text-amber-line text-xs">{message}</span>}
      <button
        type="button"
        className="btn btn-ghost px-3 py-1.5 text-sm"
        disabled={pending}
        onClick={() => {
          setMessage(null);
          startTransition(async () => {
            const result = await reorder(orderId);
            if (result.ok) router.push("/sepet");
            else setMessage(result.error);
          });
        }}
      >
        {pending ? "Ekleniyor…" : "Aynı siparişi tekrarla"}
      </button>
    </>
  );
}
