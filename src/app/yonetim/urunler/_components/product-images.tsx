"use client";

import { useState, useTransition } from "react";

import { FileUpload } from "@/components/file-upload";
import {
  addProductImage,
  deleteProductImage,
  moveProductImage,
  updateProductImage,
} from "../actions";

export type ProductImageRow = { id: string; url: string; alt: string | null };

export function ProductImages({
  productId,
  productName,
  images,
}: {
  productId: string;
  productName: string;
  images: ProductImageRow[];
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <section className="panel overflow-hidden">
      <div className="border-line flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <div>
          <h2 className="text-base font-semibold">Görseller</h2>
          <p className="text-ink-muted text-xs">
            Gerçek üretim fotoğrafları. İlk görsel ana sayfadaki ürün kartında kapak olarak çıkar.
          </p>
        </div>
        <FileUpload
          kind="SAMPLE"
          accept=".jpg,.jpeg,.png,.webp"
          label={pending ? "Ekleniyor…" : "+ Görsel ekle"}
          onUploaded={(file) =>
            run(() => addProductImage({ productId, uploadId: file.id, alt: productName }))
          }
        />
      </div>

      {images.length === 0 ? (
        <p className="text-ink-muted px-4 py-10 text-center text-sm">
          Henüz görsel yok. Görsel eklenene kadar sitede ürünün teknik çizimi ve canlı önizleme
          gösterilir.
        </p>
      ) : (
        <ul className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
          {images.map((image, index) => (
            <ImageTile
              key={`${image.id}-${image.alt ?? ""}`}
              image={image}
              isFirst={index === 0}
              isLast={index === images.length - 1}
              pending={pending}
              onMove={(direction) => run(() => moveProductImage({ imageId: image.id, direction }))}
              onAlt={(alt) => run(() => updateProductImage({ imageId: image.id, alt }))}
              onDelete={() => {
                if (confirm("Görsel üründen kaldırılsın mı?"))
                  run(() => deleteProductImage(image.id));
              }}
            />
          ))}
        </ul>
      )}

      {error && <p className="text-flame-600 px-4 pb-4 text-sm">{error}</p>}
    </section>
  );
}

function ImageTile({
  image,
  isFirst,
  isLast,
  pending,
  onMove,
  onAlt,
  onDelete,
}: {
  image: ProductImageRow;
  isFirst: boolean;
  isLast: boolean;
  pending: boolean;
  onMove: (direction: "up" | "down") => void;
  onAlt: (alt: string) => void;
  onDelete: () => void;
}) {
  const [alt, setAlt] = useState(image.alt ?? "");

  return (
    <li className="border-line overflow-hidden rounded-[6px] border">
      <div className="bg-paper-sunken relative aspect-[4/3]">
        {/* eslint-disable-next-line @next/next/no-img-element -- depolama adresi, panelde optimize edilmez */}
        <img src={image.url} alt={alt} className="h-full w-full object-cover" />
        {isFirst && <span className="badge bg-paper-raised absolute top-2 left-2">Kapak</span>}
      </div>
      <div className="space-y-2 p-2.5">
        <input
          className="field py-1.5 text-sm"
          value={alt}
          onChange={(event) => setAlt(event.target.value)}
          onBlur={() => alt !== (image.alt ?? "") && onAlt(alt)}
          placeholder="Açıklama (arama motorları ve erişilebilirlik için)"
          aria-label="Görsel açıklaması"
        />
        <div className="flex items-center justify-between text-sm">
          <div className="flex gap-1">
            <button
              type="button"
              className="btn btn-ghost px-2 py-1 text-xs"
              disabled={isFirst || pending}
              onClick={() => onMove("up")}
              aria-label="Öne al"
            >
              ←
            </button>
            <button
              type="button"
              className="btn btn-ghost px-2 py-1 text-xs"
              disabled={isLast || pending}
              onClick={() => onMove("down")}
              aria-label="Arkaya al"
            >
              →
            </button>
          </div>
          <button
            type="button"
            className="text-flame-600 text-xs hover:underline"
            disabled={pending}
            onClick={onDelete}
          >
            Kaldır
          </button>
        </div>
      </div>
    </li>
  );
}
