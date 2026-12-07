"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

/**
 * Bir wrapper elementin (tall, sticky çocuklu) kaydırma ilerlemesini 0..1
 * arasında verir. Sabit header'ın altından başlayan sticky bölümler için
 * `headerOffset` kadar pay bırakır. `entry-story` ve `opening-story` bu
 * hook'u paylaşır.
 */
export function useScrollProgress(
  wrapperRef: RefObject<HTMLElement | null>,
  headerOffset: number,
) {
  const [p, setP] = useState(0);
  const frame = useRef<number | null>(null);

  useEffect(() => {
    function measure() {
      const el = wrapperRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const viewportH = window.innerHeight - headerOffset;
      const scrollable = el.offsetHeight - viewportH;
      const effectiveTop = rect.top - headerOffset;
      const next = scrollable > 0 ? Math.min(1, Math.max(0, -effectiveTop / scrollable)) : 0;
      setP((prev) => (Math.abs(prev - next) > 0.0005 ? next : prev));
    }

    function onScroll() {
      if (frame.current !== null) return;
      frame.current = requestAnimationFrame(() => {
        frame.current = null;
        measure();
      });
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    measure();

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, [wrapperRef, headerOffset]);

  return p;
}

export function smoothstep(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export type BeatVals = { o: number; y: number; pe: "auto" | "none" };

/** Verilen [başlangıç, bitiş] aralıklarına göre her sahnenin görünürlüğünü hesaplar */
export function computeBeats(ranges: Array<[number, number]>, edge: number, p: number): BeatVals[] {
  return ranges.map(([a, b], i) => {
    const vin = i === 0 ? 1 : smoothstep(a, a + edge, p);
    const vout = i === ranges.length - 1 ? 1 : 1 - smoothstep(b - edge, b, p);
    const vis = Math.min(vin, vout);
    return {
      o: vis,
      y: (1 - vin) * 60 - (1 - vout) * 60,
      pe: vis > 0.5 ? "auto" : "none",
    };
  });
}
