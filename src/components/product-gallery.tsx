"use client";

import { useState } from "react";

/**
 * Ürün sayfasındaki üretim fotoğrafları: büyük görsel + küçük resimler.
 * Görseller /api/dosya ya da depolama CDN'inden geliyor; next/image uzak
 * adres ayarı gerektirmesin diye düz <img>, ilk görsel dışında tembel yükleme.
 */
export function ProductGallery({
  images,
  productName,
}: {
  images: Array<{ url: string; alt: string | null }>;
  productName: string;
}) {
  const [active, setActive] = useState(0);
  const current = images[active] ?? images[0];
  if (!current) return null;

  return (
    <div>
      <div className="border-line bg-paper-sunken overflow-hidden rounded-[6px] border">
        {/* eslint-disable-next-line @next/next/no-img-element -- depolama adresi */}
        <img
          src={current.url}
          alt={current.alt ?? productName}
          className="aspect-[4/3] w-full object-cover"
        />
      </div>

      {images.length > 1 && (
        <ul className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {images.map((image, index) => (
            <li key={image.url} className="shrink-0">
              <button
                type="button"
                onClick={() => setActive(index)}
                aria-label={`${index + 1}. görseli göster`}
                aria-current={index === active}
                className={`block overflow-hidden rounded-[6px] border-2 transition-colors ${
                  index === active ? "border-flame-500" : "border-transparent hover:border-line"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- depolama adresi */}
                <img
                  src={image.url}
                  alt=""
                  loading="lazy"
                  className="h-16 w-20 object-cover sm:h-20 sm:w-28"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
