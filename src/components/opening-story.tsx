"use client";

import Link from "next/link";
import { useRef } from "react";

import { useScrollProgress, computeBeats, smoothstep } from "@/lib/use-scroll-progress";

/**
 * Sitenin açılışında oynayan kısa, sinematik kaydırma dizisi.
 *
 * `entry-story`deki "Dört adım" bölümünden farklı bir sahne: burada süreç
 * değil marka konumlandırması anlatılıyor — hassasiyet, ölçü, onay disiplini.
 * Aynı sticky-scroll tekniğini kullanır (bkz. `use-scroll-progress`) ama
 * görsel imzası farklı: köşe rakamları yerine yan tarafta büyüyen bir cetvel
 * çizgisi ve arka planda yavaşça büyüyen bir mercek halkası var.
 *
 * Sayfanın en üstünde, esas 3B kahraman bölümünden önce oynar — ziyaretçiyi
 * ilk saniyede yakalayıp scroll'a davet eder.
 */

const HEADER_H = 80;

const BEATS: Array<[number, number]> = [
  [0, 0.24],
  [0.24, 0.5],
  [0.5, 0.76],
  [0.76, 1],
];
const EDGE = 0.06;

const TICK_COUNT = 24;

export function OpeningStory({ firstProductSlug }: { firstProductSlug: string | null }) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const p = useScrollProgress(wrapperRef, HEADER_H);

  const beats = computeBeats(BEATS, EDGE, p);
  const ringScale = 0.75 + 0.9 * smoothstep(0, 1, p);
  const ringOpacity = 0.16 + 0.1 * smoothstep(0, 0.5, p);
  const tickFill = Math.round(p * TICK_COUNT);
  const hintOpacity = 1 - smoothstep(0.02, 0.08, p);

  return (
    <section ref={wrapperRef} className="bg-paper relative" style={{ height: "400vh" }}>
      <div
        className="sticky overflow-hidden"
        style={{ top: HEADER_H, height: `calc(100vh - ${HEADER_H}px)` }}
      >
        {/* arka plan: yavaşça büyüyen mercek halkası */}
        <div
          aria-hidden
          className="border-flame-500 pointer-events-none absolute top-1/2 left-1/2 rounded-full"
          style={{
            width: "70vh",
            height: "70vh",
            borderWidth: 1.5,
            opacity: ringOpacity,
            transform: `translate(-50%, -50%) scale(${ringScale})`,
          }}
        />

        {/* sol taraf: dolan cetvel */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-6 z-20 hidden w-4 flex-col justify-center gap-[3px] lg:flex"
        >
          {Array.from({ length: TICK_COUNT }).map((_, i) => {
            const filled = i < tickFill;
            const long = i % 4 === 0;
            return (
              <span
                key={i}
                className={filled ? "bg-flame-500" : "bg-line"}
                style={{ height: 2, width: long ? "100%" : "55%" }}
              />
            );
          })}
        </div>

        {/* sahne 0 */}
        <Beat vals={beats[0]}>
          <div className="shell flex h-full flex-col justify-center">
            <p className="eyebrow text-flame-500 mb-7">Kurumsal baskı atölyesi</p>
            <h2 className="display-xl max-w-3xl">
              Siz tasarlayın,
              <br />
              biz birebir <span className="accent-word">basalım</span>.
            </h2>
            <p className="lede mt-9 max-w-lg">
              Yüklediğiniz dosya; renk, ölçü ve konumuyla ekranda gördüğünüz gibi üretilir.
            </p>
          </div>
        </Beat>

        {/* sahne 1 — ölçü hassasiyeti */}
        <Beat vals={beats[1]}>
          <div className="shell flex h-full flex-col justify-center">
            <p className="eyebrow text-flame-500 mb-7">Ölçü</p>
            <h2 className="display-lg max-w-2xl">
              90 ile 92 cm arasındaki fark bile <span className="accent-word">önemli</span>.
            </h2>
            <p className="text-ink-soft mt-7 max-w-lg text-lg leading-relaxed">
              Tek kancada 90, çift kancada 92 cm — milimetresi baskı kalıbına işleniyor.
            </p>
          </div>
        </Beat>

        {/* sahne 2 — onay disiplini */}
        <Beat vals={beats[2]}>
          <div className="shell flex h-full flex-col justify-center">
            <p className="eyebrow text-flame-500 mb-7">Onay</p>
            <h2 className="display-lg max-w-2xl">
              Onaylamadan <span className="accent-word">makineye girmeyiz</span>.
            </h2>
            <p className="text-ink-soft mt-7 max-w-lg text-lg leading-relaxed">
              Baskı öncesi dijital onay görselini görmeden üretime geçmiyoruz.
            </p>
          </div>
        </Beat>

        {/* sahne 3 — kapanış / cta */}
        <Beat vals={beats[3]}>
          <div className="shell flex h-full flex-col justify-center">
            <h2 className="display-lg max-w-2xl">Şimdi kendi tasarımınızı yükleyin.</h2>
            <p className="text-ink-soft mt-6 max-w-lg text-lg">50 adetten başlıyoruz.</p>
            <div className="mt-9">
              <Link
                href={firstProductSlug ? `/urun/${firstProductSlug}` : "#urunler"}
                className="btn btn-primary px-9 py-4 text-lg"
              >
                Tasarımını yükle&nbsp;&nbsp;→
              </Link>
            </div>
          </div>
        </Beat>

        <div
          className="pointer-events-none absolute inset-x-0 bottom-8 z-20 flex justify-center"
          style={{ opacity: hintOpacity }}
        >
          <span className="eyebrow">↓ Kaydırın</span>
        </div>
      </div>
    </section>
  );
}

function Beat({
  vals,
  children,
}: {
  vals: { o: number; y: number; pe: "auto" | "none" };
  children: React.ReactNode;
}) {
  return (
    <div
      className="absolute inset-0 z-10"
      style={{
        opacity: vals.o,
        transform: `translateY(${vals.y}px)`,
        pointerEvents: vals.pe,
      }}
    >
      {children}
    </div>
  );
}
