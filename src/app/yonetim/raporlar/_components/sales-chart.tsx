import { formatKurus } from "@/lib/money";
import type { Bucket } from "@/lib/reports";

/**
 * Dönem içi satış grafiği — tek seri, dilim başına bir sütun.
 * Üzerine gelince (ya da klavyeyle odaklanınca) o dilimin tutarı ve sipariş
 * sayısı görünür. Aynı veri altta tablo olarak da açılabilir.
 */
export function SalesChart({ buckets }: { buckets: Bucket[] }) {
  const max = Math.max(...buckets.map((bucket) => bucket.total), 0);
  const scale = niceMax(max);
  // Etiketler sıkışmasın: en fazla ~8 x ekseni etiketi
  const labelEvery = Math.max(1, Math.ceil(buckets.length / 8));

  if (max === 0) {
    return (
      <p className="text-ink-muted py-16 text-center text-sm">
        Bu dönemde satış yok.
      </p>
    );
  }

  return (
    <div>
      <div className="flex gap-3">
        {/* y ekseni: yalnızca üst değer ve sıfır — grafik sade kalsın */}
        <div className="text-ink-muted spec flex h-56 w-16 shrink-0 whitespace-nowrap flex-col justify-between text-right text-[11px]">
          <span>{compactLira(scale)}</span>
          <span>{compactLira(scale / 2)}</span>
          <span>0</span>
        </div>

        <div className="relative h-56 min-w-0 flex-1">
          {/* yardımcı çizgiler */}
          <div className="border-line-soft absolute inset-x-0 top-0 border-t" />
          <div className="border-line-soft absolute inset-x-0 top-1/2 border-t" />
          <div className="border-line absolute inset-x-0 bottom-0 border-t" />

          <div className="absolute inset-0 flex items-end gap-[2px]">
            {buckets.map((bucket) => {
              const height = (bucket.total / scale) * 100;
              return (
                <div
                  key={bucket.key}
                  tabIndex={0}
                  aria-label={`${bucket.label}: ${formatKurus(bucket.total)}, ${bucket.orders} sipariş`}
                  className="group relative flex h-full min-w-0 flex-1 items-end outline-none"
                >
                  <div className="bg-paper-sunken/0 group-hover:bg-paper-sunken/70 group-focus-visible:bg-paper-sunken/70 absolute inset-0 rounded-t-[4px]" />
                  <div
                    className="bg-flame-500 group-hover:bg-flame-600 relative w-full rounded-t-[4px]"
                    style={{
                      height: bucket.total > 0 ? `max(${height}%, 2px)` : 0,
                    }}
                  />
                  <div className="bg-ink text-paper pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden -translate-x-1/2 rounded-[6px] px-2.5 py-1.5 text-xs whitespace-nowrap shadow-lg group-hover:block group-focus-visible:block">
                    <p className="text-paper/70">{bucket.label}</p>
                    <p className="spec font-semibold">
                      {formatKurus(bucket.total)}
                    </p>
                    <p className="text-paper/70">{bucket.orders} sipariş</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="text-ink-muted mt-2 flex gap-[2px] pl-[4.75rem] text-[11px]">
        {buckets.map((bucket, index) => (
          <span
            key={bucket.key}
            className="min-w-0 flex-1 truncate text-center"
          >
            {index % labelEvery === 0 ? shortLabel(bucket.label) : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Eksenin üst değeri: 1, 2, 2,5 veya 5'in 10'un kuvvetiyle çarpımı */
function niceMax(kurus: number) {
  if (kurus <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(kurus));
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (step * magnitude >= kurus) return step * magnitude;
  }
  return 10 * magnitude;
}

const axis = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });

/** Eksen etiketi: 250 ₺, 12,5 bin ₺, 1,2 mn ₺ */
function compactLira(kurus: number) {
  const lira = kurus / 100;
  if (lira >= 1_000_000) return `${axis.format(lira / 1_000_000)} mn ₺`;
  if (lira >= 1_000) return `${axis.format(lira / 1_000)} bin ₺`;
  return `${axis.format(lira)} ₺`;
}

/** "7 Aralık" → "7 Ara", "Aralık 2026" → "Ara 26" */
function shortLabel(label: string) {
  return label
    .replace(/([A-Za-zÇĞİÖŞÜçğıöşü]{3})[a-zçğıöşü]*/g, "$1")
    .replace(/ 20(\d\d)$/, " $1");
}
