"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

/**
 * 3B sahne yalnızca istemcide yükleniyor: three.js sunucuda çalışmaz ve ilk
 * boyanmayı bekletmesin diye ayrı parçaya alındı.
 *
 * Tuval, kapsayıcının ölçüsü kesinleşmeden bağlanmıyor. Sahne dinamik
 * yüklendiği için R3F'in kendi ölçüm katmanı ilk kareyi ıskalayıp tuvali
 * 300×150 varsayılanında bırakabiliyordu; ölçüyü burada alıp piksel olarak
 * vermek bu yarışı tamamen ortadan kaldırıyor.
 */
const LanyardScene = dynamic(() => import("./scene"), {
  ssr: false,
  loading: () => <SceneSkeleton />,
});

function SceneSkeleton() {
  return (
    <div className="flex h-full w-full items-center justify-center" aria-hidden>
      <div className="border-line h-3/5 w-px animate-pulse border-l border-dashed" />
    </div>
  );
}

/**
 * WebGL yoksa 3B sahne hiç kurulmamalı; eski makinelerde boş kutu kalmasın.
 * Sonuç bir kez hesaplanıp saklanır — render sırasında okunduğu için her
 * seferinde yeni bir tuval açılmasın.
 */
let webglSupport: boolean | null = null;
function hasWebGL() {
  if (webglSupport === null) {
    try {
      const probe = document.createElement("canvas");
      webglSupport = Boolean(probe.getContext("webgl2") ?? probe.getContext("webgl"));
    } catch {
      webglSupport = false;
    }
  }
  return webglSupport;
}

// WebGL desteği oturum boyunca değişmez; abone olunacak bir şey yok
const subscribeNever = () => () => {};

export function Lanyard3D({
  widthMm,
  textureUrl,
  className,
  fallback,
}: {
  widthMm?: number;
  textureUrl?: string;
  className?: string;
  /** WebGL desteklenmiyorsa gösterilecek içerik */
  fallback?: React.ReactNode;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [visible, setVisible] = useState(true);
  // Sunucuda null (bilinmiyor → iskelet), tarayıcıda gerçek destek
  const supported = useSyncExternalStore(subscribeNever, hasWebGL, () => null);

  // Ekrandan çıkınca çizim döngüsünü durdur: hero'nun sürekli dönmesi sayfanın
  // geri kalanında boşuna GPU yakıyor ve zayıf makinelerde kaydırmayı tırmalıyor.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { rootMargin: "120px" },
    );
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const measure = () => {
      const rect = host.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize((previous) =>
          previous && Math.abs(previous.width - rect.width) < 1 &&
          Math.abs(previous.height - rect.height) < 1
            ? previous
            : { width: rect.width, height: rect.height },
        );
      }
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  /*
   * R3F kendi iç ölçümünü ResizeObserver ile yapıyor ama bazı gömülü
   * tarayıcılarda o gözlemci ilk kareyi hiç bildirmiyor ve tuval 300×150
   * varsayılanında kalıyor. Ölçüm katmanı pencere olaylarını da dinlediği için
   * tuval bağlandıktan sonra tetiklenen resize olayı doğru boyutu yerleştiriyor.
   * Bu efekt tuval bağlandıktan sonra çalışır (üst bileşen efektleri sonradır),
   * boyut oturunca kendini durdurur.
   */
  useEffect(() => {
    if (!size) return;

    let cancelled = false;
    const settled = () => {
      const canvas = hostRef.current?.querySelector("canvas");
      return canvas ? Math.abs(canvas.clientWidth - size.width) < 2 : false;
    };

    const nudge = (attempt: number) => {
      if (cancelled || settled() || attempt > 8) return;
      window.dispatchEvent(new Event("resize"));
      window.setTimeout(() => nudge(attempt + 1), 120);
    };

    const timer = window.setTimeout(() => nudge(0), 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [size]);

  if (supported === false) {
    return (
      <div className={className}>
        {fallback ?? <SceneSkeleton />}
      </div>
    );
  }

  return (
    <div ref={hostRef} className={className}>
      {size ? (
        <LanyardScene
          widthMm={widthMm}
          textureUrl={textureUrl}
          width={size.width}
          height={size.height}
          active={visible}
        />
      ) : (
        <SceneSkeleton />
      )}
    </div>
  );
}
