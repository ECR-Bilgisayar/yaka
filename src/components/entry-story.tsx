"use client";

import Link from "next/link";
import { useRef } from "react";

import { useScrollProgress, computeBeats, smoothstep, type BeatVals } from "@/lib/use-scroll-progress";

/**
 * Kaydırmayla ilerleyen sinematik "Dört adım" bölümü.
 *
 * Ana sayfadaki eski statik Süreç bölümünün yerini alır — aynı dört adımı
 * (Tasarla / Onayla / Üretelim / Teslim al) anlatır, sadece kaydırma
 * ilerlemesine bağlı bir sahne dizisi olarak. Site üstündeki sabit header
 * (h-20 = 80px) her zaman görünür kalması için sticky alan onun altından
 * başlıyor.
 *
 * Zamanlama (B) ve smoothstep matematiği claude.ai/design'daki onaylanmış
 * tasarımla birebir aynı; sadece kaydırma ilerlemesi artık `window.scrollY`
 * yerine bu bileşenin kendi sınırlarına göre hesaplanıyor (sayfada tek
 * bölüm değil, birçok bölümden biri olduğu için).
 */

const HEADER_H = 80;

const BEATS: Array<[number, number]> = [
  [0, 0.13],
  [0.13, 0.315],
  [0.315, 0.5],
  [0.5, 0.685],
  [0.685, 0.87],
  [0.87, 1],
];
const EDGE = 0.045;

function computeVals(p: number) {
  const beats = computeBeats(BEATS, EDGE, p);

  let idx = 1;
  for (let i = 1; i <= 4; i++) if (p >= BEATS[i][0]) idx = i;

  return {
    beats,
    idx: `0${idx}`,
    hudOp: smoothstep(0.1, 0.16, p) * (1 - smoothstep(0.88, 0.95, p)),
    hintOp: 1 - smoothstep(0.01, 0.05, p),
    dash: 1 - smoothstep(0.04, 0.9, p),
    bar: `${(p * 100).toFixed(2)}%`,
    ringS: 0.6 + 0.4 * smoothstep(0.87, 0.97, p),
  };
}

const STEPS = [
  {
    label: "Adım 01",
    title: "Tasarla",
    body: "Şablonu indirin, tasarımınızı hazırlayıp yükleyin. Ölçü ve çözünürlüğü anında kontrol ediyoruz.",
    align: "left" as const,
    corner: "01",
  },
  {
    label: "Adım 02",
    title: "Onayla",
    body: "Baskı öncesi dijital onay görselini gönderiyoruz. Onayınız olmadan makineye girmiyor.",
    align: "right" as const,
    corner: "02",
  },
  {
    label: "Adım 03",
    title: "Üretelim",
    body: "",
    align: "left" as const,
    corner: "03",
  },
  {
    label: "Adım 04",
    title: "Teslim al",
    body: "Kargoyla adresinize gönderiyoruz, takip numarasını panelinizden görüyorsunuz.",
    align: "right" as const,
    corner: "04",
  },
];

export function EntryStory({ productionDays }: { productionDays: number | null }) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const p = useScrollProgress(wrapperRef, HEADER_H);
  const v = computeVals(p);
  const step3Body = productionDays
    ? `Onayınızdan sonra ${productionDays} iş gününde üretiyoruz.`
    : "Onayınızdan sonra üretime alıyoruz.";

  return (
    <section ref={wrapperRef} className="bg-paper relative" style={{ height: "600vh" }}>
      <div
        className="sticky overflow-hidden"
        style={{ top: HEADER_H, height: `calc(100vh - ${HEADER_H}px)` }}
      >
        {/* çizilen çizgi */}
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 z-0 h-full w-full"
          aria-hidden
        >
          <path
            d="M -60 140 C 380 340, 260 720, 720 480 C 1180 240, 1080 780, 1520 640"
            fill="none"
            stroke="var(--color-flame-500)"
            strokeWidth={2}
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={v.dash}
            opacity={0.85}
          />
        </svg>

        {/* sahne 0 — giriş */}
        <Beat vals={v.beats[0]}>
          <div className="shell flex h-full flex-col justify-center">
            <p className="eyebrow text-flame-500 mb-7">Kurumsal yaka ipi baskısı</p>
            <h2 className="display-xl max-w-3xl">
              Dört adım,
              <br />
              sürprizsiz teslim<span className="text-flame-500">.</span>
            </h2>
            <p className="lede mt-9 max-w-lg">
              Şablonu indirin, tasarımınızı yükleyin, onaylayın. Üretip kapınıza teslim edelim.
            </p>
          </div>
        </Beat>

        {/* sahne 1-4 — adımlar */}
        {STEPS.map((step, i) => (
          <Beat key={step.title} vals={v.beats[i + 1]}>
            <div className="shell relative flex h-full items-center">
              <div
                aria-hidden
                className={`pointer-events-none absolute bottom-[-7vh] text-[36vw] leading-[0.8] font-bold select-none ${
                  step.align === "left" ? "right-[-3vw]" : "left-[-3vw]"
                }`}
                style={{ color: "transparent", WebkitTextStroke: "2px var(--color-line)" }}
              >
                {step.corner}
              </div>

              <div className={`max-w-xl ${step.align === "right" ? "ml-auto text-right" : ""}`}>
                <p className="eyebrow text-flame-500 mb-5">{step.label}</p>
                <h2 className="display-lg">
                  {step.title}
                  <span className="text-flame-500">.</span>
                </h2>
                <p className="text-ink-soft mt-7 text-lg leading-relaxed text-pretty">
                  {step.title === "Üretelim" ? step3Body : step.body}
                </p>
              </div>
            </div>
          </Beat>
        ))}

        {/* sahne 5 — kapanış */}
        <Beat vals={v.beats[5]}>
          <div className="flex h-full flex-col items-center justify-center px-8 text-center">
            <div
              aria-hidden
              className="border-flame-500 pointer-events-none absolute rounded-full opacity-35"
              style={{
                width: "56vh",
                height: "56vh",
                borderWidth: 2,
                transform: `scale(${v.ringS})`,
              }}
            />
            <h2 className="display-lg relative max-w-2xl">Tasarımınız hazır mı?</h2>
            <p className="text-ink-soft relative mt-6 mb-10 text-lg">50 adetten başlıyoruz.</p>
            <Link href="/teklif" className="btn btn-primary relative px-11 py-5 text-lg">
              Hemen Sipariş Ver&nbsp;&nbsp;→
            </Link>
          </div>
        </Beat>

        {/* alt bilgi çubuğu */}
        <div
          className="pointer-events-none absolute bottom-8 left-10 z-20 flex items-baseline gap-2"
          style={{ opacity: v.hudOp }}
        >
          <span className="spec text-ink text-4xl font-medium">{v.idx}</span>
          <span className="text-ink-muted text-sm font-medium">/ 04</span>
        </div>

        <div
          className="pointer-events-none absolute inset-x-0 bottom-8 z-20 flex justify-center"
          style={{ opacity: v.hintOp }}
        >
          <span className="eyebrow">↓ Kaydırın</span>
        </div>

        <div className="bg-line absolute inset-x-0 bottom-0 z-20 h-[3px]">
          <div className="bg-flame-500 h-full" style={{ width: v.bar }} />
        </div>
      </div>
    </section>
  );
}

function Beat({ vals, children }: { vals: BeatVals; children: React.ReactNode }) {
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
