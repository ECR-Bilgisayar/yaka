/**
 * Sitenin çizimleri — satır içi SVG, renkler tasarım tokenlarından
 * (currentColor + Tailwind renk sınıfları). Dekoratif oldukları için
 * ekran okuyuculardan gizlenir; anlamı yanındaki metin taşır.
 */

/** 404 ve boş sayfalar: düğümlenmiş yaka ipi */
export function KnottedLanyard({ className }: { className?: string }) {
  // İpin tek bir yolu: soldan gelir, ortada düğüm atar, sağ altta kancada biter
  const strap =
    "M18 46 C 80 18, 150 24, 178 66 C 200 100, 166 138, 136 120 C 106 102, 128 62, 168 74 C 210 88, 236 132, 250 170";
  return (
    <svg viewBox="0 0 320 240" fill="none" aria-hidden className={className}>
      {/* gölge */}
      <ellipse cx="160" cy="226" rx="110" ry="6" className="fill-ink/5" />
      {/* ip */}
      <path d={strap} className="stroke-ink" strokeWidth="14" strokeLinecap="round" />
      {/* baskı çizgisi */}
      <path
        d={strap}
        className="stroke-flame-500"
        strokeWidth="2"
        strokeDasharray="10 8"
        strokeLinecap="round"
      />
      {/* düğümde üstten geçen parça: önce zemin rengiyle boşluk, sonra ip */}
      <path
        d="M146 122 C 166 132, 192 112, 186 86"
        className="stroke-paper"
        strokeWidth="22"
        strokeLinecap="round"
      />
      <path
        d="M146 122 C 166 132, 192 112, 186 86"
        className="stroke-ink"
        strokeWidth="14"
        strokeLinecap="round"
      />
      <path
        d="M146 122 C 166 132, 192 112, 186 86"
        className="stroke-flame-500"
        strokeWidth="2"
        strokeDasharray="10 8"
        strokeLinecap="round"
      />
      {/* klips ve kanca */}
      <rect x="242" y="168" width="18" height="16" rx="3" className="fill-ink-soft" />
      <path
        d="M251 184 v20 a10 10 0 1 1 -14 -7"
        className="stroke-ink-muted"
        strokeWidth="4"
        strokeLinecap="round"
      />
      {/* sol uçtaki kesik */}
      <path d="M12 40 l10 14" className="stroke-paper" strokeWidth="3" />
    </svg>
  );
}

/**
 * Ürün kartında görsel yokken: ürünün teknik çizimi. Yaka ipinde kanca
 * sayısı, kartta en-boy oranı ve ölçüler gerçek ürün verisinden.
 */
export function ProductSketch({
  kind,
  hookType,
  widthMm,
  heightMm,
  sizeLabel,
  className,
}: {
  kind: string;
  hookType: string | null;
  widthMm: number | null;
  heightMm: number | null;
  sizeLabel: string | null;
  className?: string;
}) {
  return (
    <div
      className={`bg-paper-sunken relative ${className ?? ""}`}
      style={{
        // ölçü kağıdı ızgarası
        backgroundImage:
          "linear-gradient(var(--color-line) 1px, transparent 1px), linear-gradient(90deg, var(--color-line) 1px, transparent 1px)",
        backgroundSize: "24px 24px",
        backgroundPosition: "-1px -1px",
      }}
    >
      {kind === "CARD" ? (
        <CardSketch widthMm={widthMm} heightMm={heightMm} />
      ) : (
        <LanyardSketch double={hookType === "DOUBLE"} sizeLabel={sizeLabel} />
      )}
    </div>
  );
}

function LanyardSketch({ double, sizeLabel }: { double: boolean; sizeLabel: string | null }) {
  // V biçiminde ip; tek kancada iki uç tek klipste birleşir, çift kancada
  // her ucun kendi kancası var
  const left = double ? "M92 14 C 106 70, 134 114, 147 136" : "M92 14 C 106 70, 140 116, 156 134";
  const right = double
    ? "M228 14 C 214 70, 186 114, 173 136"
    : "M228 14 C 214 70, 180 116, 164 134";
  return (
    <svg viewBox="0 0 320 180" fill="none" aria-hidden className="h-full w-full">
      {[left, right].map((d) => (
        <g key={d}>
          <path d={d} className="stroke-ink" strokeWidth="11" strokeLinecap="round" />
          <path
            d={d}
            className="stroke-flame-500"
            strokeWidth="1.5"
            strokeDasharray="8 7"
            strokeLinecap="round"
          />
        </g>
      ))}
      {(double ? [147, 173] : [160]).map((x) => (
        <g key={x}>
          <rect x={x - 8} y="134" width="16" height="12" rx="2.5" className="fill-ink-soft" />
          <path
            d={`M${x} 146 v12 a7 7 0 1 1 -10 -5`}
            className="stroke-ink-muted"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
      ))}
      {/* boy ölçüsü */}
      {sizeLabel && (
        <g className="text-ink-muted">
          <path d="M40 14 V 150 M34 14 H46 M34 150 H46" stroke="currentColor" strokeWidth="1" />
          <text
            x="30"
            y="86"
            transform="rotate(-90 30 86)"
            textAnchor="middle"
            className="fill-current font-mono"
            fontSize="11"
          >
            {sizeLabel}
          </text>
        </g>
      )}
    </svg>
  );
}

function CardSketch({ widthMm, heightMm }: { widthMm: number | null; heightMm: number | null }) {
  // Kart dikey; çizim alanına oranı korunarak sığdırılır
  const w = widthMm ?? 90;
  const h = heightMm ?? 130;
  const scale = 132 / h;
  const cw = Math.round(w * scale);
  const ch = Math.round(h * scale);
  const x = 160 - cw / 2;
  const y = 22;
  return (
    <svg viewBox="0 0 320 180" fill="none" aria-hidden className="h-full w-full">
      <rect
        x={x}
        y={y}
        width={cw}
        height={ch}
        rx="5"
        className="fill-paper-raised stroke-ink"
        strokeWidth="1.5"
      />
      {/* askı deliği */}
      <rect
        x={160 - 11}
        y={y + 7}
        width="22"
        height="5"
        rx="2.5"
        className="stroke-ink-muted"
        strokeWidth="1.2"
      />
      {/* örnek içerik: logo şeridi, fotoğraf, isim */}
      <rect x={x + 10} y={y + 20} width={cw - 20} height="8" rx="1.5" className="fill-flame-500" />
      <rect x={160 - 14} y={y + 40} width="28" height="32" rx="2" className="fill-line" />
      <rect x={x + 16} y={y + 82} width={cw - 32} height="5" rx="1.5" className="fill-ink-soft" />
      <rect x={x + 24} y={y + 92} width={cw - 48} height="4" rx="1.5" className="fill-line" />
      {/* ölçüler */}
      <g className="text-ink-muted">
        <path
          d={`M${x} ${y + ch + 10} H${x + cw} M${x} ${y + ch + 6} V${y + ch + 14} M${x + cw} ${y + ch + 6} V${y + ch + 14}`}
          stroke="currentColor"
          strokeWidth="1"
        />
        <text
          x="160"
          y={y + ch + 24}
          textAnchor="middle"
          className="fill-current font-mono"
          fontSize="10"
        >
          {w} mm
        </text>
        <path
          d={`M${x + cw + 12} ${y} V${y + ch} M${x + cw + 8} ${y} H${x + cw + 16} M${x + cw + 8} ${y + ch} H${x + cw + 16}`}
          stroke="currentColor"
          strokeWidth="1"
        />
        <text x={x + cw + 22} y={y + ch / 2 + 3} className="fill-current font-mono" fontSize="10">
          {h} mm
        </text>
      </g>
    </svg>
  );
}
