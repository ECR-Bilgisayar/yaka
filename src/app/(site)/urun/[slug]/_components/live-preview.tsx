"use client";

/**
 * Canlı önizleme.
 *
 * Yaka ipinde tasarım, ipin boyunca dönerek uygulanır — bu yüzden yüklenen
 * yatay tasarım dosyası 90° çevrilip şeride kırpılır. Tek kanca ile çift kanca
 * arasındaki fark görselde de görünsün diye kanca sayısı ürüne göre çiziliyor.
 * Kartta ise tasarım, kartın en-boy oranına göre yerleştirilir.
 */

export type PreviewDesign = {
  url: string;
  widthPx: number | null;
  heightPx: number | null;
  isPreviewable: boolean;
  originalName: string;
};

const STRAP_LEFT_X = 92;
const STRAP_RIGHT_X = 180;
const STRAP_TOP = 16;
const STRAP_BOTTOM = 300;
const HOOK_TOP = 300;

export function LivePreview({
  kind,
  design,
  strapWidthMm,
  lengthCm,
  hookType,
  cardWidthMm,
  cardHeightMm,
  withPouch,
}: {
  kind: string;
  design: PreviewDesign | null;
  strapWidthMm: number;
  lengthCm: number | null;
  hookType: "SINGLE" | "DOUBLE" | null;
  cardWidthMm: number | null;
  cardHeightMm: number | null;
  withPouch?: boolean;
}) {
  if (kind === "CARD") {
    return (
      <CardPreview
        design={design}
        widthMm={cardWidthMm}
        heightMm={cardHeightMm}
        withPouch={withPouch}
      />
    );
  }

  // Şerit genişliği seçilen ip genişliğiyle orantılı çizilir (10 mm → ince, 25 mm → kalın)
  const strapPx = Math.max(14, Math.min(40, strapWidthMm * 1.4));
  const isDouble = hookType === "DOUBLE";

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox="0 0 272 380"
        className="h-[380px] w-full max-w-[272px]"
        role="img"
        aria-label={design ? `Tasarım önizlemesi: ${design.originalName}` : "Yaka ipi önizlemesi"}
      >
        <defs>
          <clipPath id="strapLeft">
            <rect x={STRAP_LEFT_X} y={STRAP_TOP} width={strapPx} height={STRAP_BOTTOM - STRAP_TOP} rx={2} />
          </clipPath>
          <clipPath id="strapRight">
            <rect x={STRAP_RIGHT_X} y={STRAP_TOP} width={strapPx} height={STRAP_BOTTOM - STRAP_TOP} rx={2} />
          </clipPath>
          <linearGradient id="metal" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#9aa3a8" />
            <stop offset="45%" stopColor="#e2e6e8" />
            <stop offset="100%" stopColor="#8b9499" />
          </linearGradient>
        </defs>

        {[
          { x: STRAP_LEFT_X, clip: "url(#strapLeft)" },
          { x: STRAP_RIGHT_X, clip: "url(#strapRight)" },
        ].map((strap) => (
          <g key={strap.x}>
            <rect
              x={strap.x}
              y={STRAP_TOP}
              width={strapPx}
              height={STRAP_BOTTOM - STRAP_TOP}
              rx={2}
              fill={design?.isPreviewable ? "#fff" : "var(--color-paper-sunken)"}
              stroke="var(--color-line)"
            />

            {design?.isPreviewable && (
              <g clipPath={strap.clip}>
                {/*
                  Tasarım dosyası yatay (uzun kenar ipin boyu). 90° döndürünce
                  yerel (u,v) → (-v, u) oluyor; bu yüzden görsel sıfır noktasına
                  yerleştirilip şeridin sağ üst köşesine taşınıyor.
                */}
                <image
                  href={design.url}
                  x={0}
                  y={0}
                  width={STRAP_BOTTOM - STRAP_TOP}
                  height={strapPx}
                  preserveAspectRatio="none"
                  transform={`translate(${strap.x + strapPx}, ${STRAP_TOP}) rotate(90)`}
                />
              </g>
            )}

            {!design && (
              <g opacity={0.5}>
                {Array.from({ length: 9 }).map((_, index) => (
                  <line
                    key={index}
                    x1={strap.x + 3}
                    x2={strap.x + strapPx - 3}
                    y1={STRAP_TOP + 24 + index * 30}
                    y2={STRAP_TOP + 24 + index * 30}
                    stroke="var(--color-line)"
                    strokeDasharray="3 4"
                  />
                ))}
              </g>
            )}
          </g>
        ))}

        {isDouble ? (
          <>
            <Hook x={STRAP_LEFT_X + strapPx / 2} />
            <Hook x={STRAP_RIGHT_X + strapPx / 2} />
          </>
        ) : (
          <>
            {/* Tek kancada iki şerit birleşip tek kancaya iner */}
            <path
              d={`M ${STRAP_LEFT_X + strapPx / 2} ${STRAP_BOTTOM}
                  L ${(STRAP_LEFT_X + STRAP_RIGHT_X + strapPx) / 2} ${STRAP_BOTTOM + 18}
                  L ${STRAP_RIGHT_X + strapPx / 2} ${STRAP_BOTTOM}`}
              fill="none"
              stroke="var(--color-line)"
              strokeWidth={strapPx * 0.5}
              strokeLinejoin="round"
              opacity={0.7}
            />
            <Hook x={(STRAP_LEFT_X + STRAP_RIGHT_X + strapPx) / 2} y={HOOK_TOP + 18} />
          </>
        )}
      </svg>

      <div className="text-ink-muted spec mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs">
        {lengthCm && <span>boy {lengthCm} cm</span>}
        <span>genişlik {strapWidthMm} mm</span>
        <span>{isDouble ? "çift kanca" : "tek kanca"}</span>
      </div>
    </div>
  );
}

function Hook({ x, y = HOOK_TOP }: { x: number; y?: number }) {
  return (
    <g transform={`translate(${x - 9}, ${y})`}>
      <rect x={5} y={0} width={8} height={10} rx={2} fill="url(#metal)" stroke="#7d878c" strokeWidth={0.6} />
      <path
        d="M 9 10 a 9 9 0 1 0 0.01 0 M 9 14 a 5 5 0 1 1 -0.01 0"
        fill="url(#metal)"
        stroke="#7d878c"
        strokeWidth={0.6}
      />
      <path
        d="M 9 28 v 14 a 7 7 0 0 0 7 7 h 2"
        fill="none"
        stroke="url(#metal)"
        strokeWidth={4}
        strokeLinecap="round"
      />
    </g>
  );
}

function CardPreview({
  design,
  widthMm,
  heightMm,
  withPouch,
}: {
  design: PreviewDesign | null;
  widthMm: number | null;
  heightMm: number | null;
  withPouch?: boolean;
}) {
  const width = widthMm ?? 100;
  const height = heightMm ?? 140;
  const displayHeight = 340;
  const displayWidth = (width / height) * displayHeight;

  return (
    <div className="flex flex-col items-center">
      <div className="relative" style={{ width: displayWidth, height: displayHeight }}>
        {withPouch && (
          <div
            className="border-ink-muted/30 absolute -inset-2 rounded-[8px] border-2 bg-white/40"
            aria-hidden
          />
        )}

        <div className="border-line relative h-full w-full overflow-hidden rounded-[6px] border bg-white">
          {design?.isPreviewable ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={design.url}
              alt={`Tasarım önizlemesi: ${design.originalName}`}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="bg-paper-sunken flex h-full w-full flex-col items-center justify-center gap-2">
              <span className="text-ink-muted spec text-sm">
                {width} × {height} mm
              </span>
              {design && (
                <span className="text-ink-muted px-4 text-center text-xs">
                  Bu dosya tarayıcıda önizlenemiyor, üretim öncesi biz kontrol edeceğiz.
                </span>
              )}
            </div>
          )}

          {/* Kart deliği */}
          <span className="border-line absolute top-3 left-1/2 h-1.5 w-8 -translate-x-1/2 rounded-full border bg-white/80" />
        </div>
      </div>

      <div className="text-ink-muted spec mt-3 flex gap-4 text-xs">
        <span>
          {width} × {height} mm
        </span>
        {withPouch && <span>yaka poşetli</span>}
      </div>
    </div>
  );
}
