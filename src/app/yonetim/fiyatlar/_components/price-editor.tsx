"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { formatLira } from "@/lib/money";
import { savePrices } from "../actions";
import { addPriceTier, deletePriceTier } from "../../urunler/actions";

export type ProductPricing = {
  id: string;
  name: string;
  kind: string;
  minQuantity: number;
  sizeLabel: string | null;
  tiers: Array<{
    id: string;
    minQuantity: number;
    maxQuantity: number | null;
    unitPrice: number;
    requiresQuote: boolean;
  }>;
};

export type OptionPricing = {
  id: string;
  code: string;
  label: string;
  inputType: string;
  values: Array<{
    id: string;
    label: string;
    unitPriceDelta: number;
    setupFee: number;
  }>;
};

type TierDraft = { unitPrice: string; requiresQuote: boolean };
type ValueDraft = { unitPriceDelta: string; setupFee: string };

function tierLabel(min: number, max: number | null) {
  return max === null ? `${min}+ adet` : `${min} – ${max} adet`;
}

/** Boş girdi 0 sayılır; virgüllü Türkçe yazım da kabul edilir */
function parseAmount(input: string) {
  if (!input.trim()) return 0;
  const normalized = input.replace(/\./g, "").replace(",", ".");
  const value = Number(normalized);
  return Number.isFinite(value) ? value : 0;
}

export function PriceEditor({
  products,
  options,
}: {
  products: ProductPricing[];
  options: OptionPricing[];
}) {
  const [tierDrafts, setTierDrafts] = useState<Record<string, TierDraft>>(() =>
    Object.fromEntries(
      products.flatMap((product) =>
        product.tiers.map((tier) => [
          tier.id,
          {
            unitPrice: tier.unitPrice ? String(tier.unitPrice) : "",
            // Fiyatı olmayan kademe zaten zorunlu olarak teklife düşüyor. Bunu
            // kullanıcının bilinçli tercihi saymayalım; yoksa tutar girildiği an
            // işaret açık kaldığı için fiyat sitede yine görünmez.
            requiresQuote: tier.unitPrice > 0 && tier.requiresQuote,
          },
        ]),
      ),
    ),
  );

  const [valueDrafts, setValueDrafts] = useState<Record<string, ValueDraft>>(() =>
    Object.fromEntries(
      options.flatMap((option) =>
        option.values.map((value) => [
          value.id,
          {
            unitPriceDelta: value.unitPriceDelta ? String(value.unitPriceDelta) : "",
            setupFee: value.setupFee ? String(value.setupFee) : "",
          },
        ]),
      ),
    ),
  );

  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [newTier, setNewTier] = useState<{ productId: string; min: string; max: string } | null>(
    null,
  );

  const emptyTierCount = useMemo(
    () => Object.values(tierDrafts).filter((draft) => parseAmount(draft.unitPrice) === 0).length,
    [tierDrafts],
  );

  function handleSave() {
    setMessage(null);
    startTransition(async () => {
      const result = await savePrices({
        tiers: Object.entries(tierDrafts).map(([id, draft]) => ({
          id,
          unitPrice: parseAmount(draft.unitPrice),
          requiresQuote: draft.requiresQuote,
        })),
        optionValues: Object.entries(valueDrafts).map(([id, draft]) => ({
          id,
          unitPriceDelta: parseAmount(draft.unitPriceDelta),
          setupFee: parseAmount(draft.setupFee),
        })),
      });

      setMessage(
        result.ok
          ? { tone: "ok", text: `Kaydedildi — ${result.updated} kalem güncellendi.` }
          : { tone: "error", text: result.error },
      );
    });
  }

  return (
    <div className="space-y-8">
      {products.map((product) => (
        <section key={product.id} className="panel overflow-hidden">
          <div className="border-line flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-3">
            <h2 className="text-base font-semibold">{product.name}</h2>
            {product.sizeLabel && <span className="badge spec">{product.sizeLabel}</span>}
            <span className="badge">min {product.minQuantity} adet</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="text-ink-muted border-line border-b text-left text-xs uppercase">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Adet kademesi</th>
                  <th className="px-4 py-2.5 font-medium">Birim fiyat (₺, KDV hariç)</th>
                  <th className="px-4 py-2.5 font-medium">Teklife yönlendir</th>
                  <th className="px-4 py-2.5 text-right font-medium">Örnek toplam</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {product.tiers.map((tier) => {
                  const draft = tierDrafts[tier.id];
                  const unit = parseAmount(draft.unitPrice);
                  const sampleQty = tier.maxQuantity ?? tier.minQuantity;
                  return (
                    <tr key={tier.id} className="border-line-soft border-b last:border-0">
                      <td className="spec px-4 py-2.5 font-medium whitespace-nowrap">
                        {tierLabel(tier.minQuantity, tier.maxQuantity)}
                      </td>
                      <td className="px-4 py-2.5">
                        <input
                          type="text"
                          inputMode="decimal"
                          className="field spec max-w-36 py-2"
                          placeholder="0,00"
                          value={draft.unitPrice}
                          onChange={(event) =>
                            setTierDrafts((prev) => ({
                              ...prev,
                              [tier.id]: { ...prev[tier.id], unitPrice: event.target.value },
                            }))
                          }
                          aria-label={`${product.name} ${tierLabel(tier.minQuantity, tier.maxQuantity)} birim fiyat`}
                        />
                      </td>
                      <td className="px-4 py-2.5">
                        <label className="text-ink-soft inline-flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            className="accent-flame-500 size-4"
                            checked={unit === 0 ? true : draft.requiresQuote}
                            disabled={unit === 0}
                            onChange={(event) =>
                              setTierDrafts((prev) => ({
                                ...prev,
                                [tier.id]: {
                                  ...prev[tier.id],
                                  requiresQuote: event.target.checked,
                                },
                              }))
                            }
                          />
                          {unit === 0 ? "fiyat girilmedi" : "teklif"}
                        </label>
                      </td>
                      <td className="spec text-ink-muted px-4 py-2.5 text-right whitespace-nowrap">
                        {unit > 0 ? `${sampleQty} × ${formatLira(unit)} = ${formatLira(unit * sampleQty)}` : "—"}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          className="text-flame-600 text-sm hover:underline"
                          disabled={pending}
                          onClick={() => {
                            if (!confirm(`${tierLabel(tier.minQuantity, tier.maxQuantity)} kademesi silinsin mi?`)) return;
                            startTransition(async () => {
                              const result = await deletePriceTier(tier.id);
                              if (result.ok) router.refresh();
                              else setMessage({ tone: "error", text: result.error });
                            });
                          }}
                        >
                          Sil
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="border-line-soft flex flex-wrap items-end gap-2 border-t px-4 py-3">
            {newTier?.productId === product.id ? (
              <>
                <label className="text-sm">
                  <span className="field-label">Alt sınır</span>
                  <input
                    type="number"
                    min={1}
                    className="field spec w-28 py-2"
                    value={newTier.min}
                    onChange={(e) => setNewTier({ ...newTier, min: e.target.value })}
                  />
                </label>
                <label className="text-sm">
                  <span className="field-label">Üst sınır (boş = sınırsız)</span>
                  <input
                    type="number"
                    min={1}
                    className="field spec w-40 py-2"
                    value={newTier.max}
                    onChange={(e) => setNewTier({ ...newTier, max: e.target.value })}
                  />
                </label>
                <button
                  type="button"
                  className="btn btn-ink py-2.5"
                  disabled={pending}
                  onClick={() =>
                    startTransition(async () => {
                      const result = await addPriceTier({
                        productId: product.id,
                        minQuantity: Number(newTier.min),
                        maxQuantity: newTier.max.trim() ? Number(newTier.max) : null,
                      });
                      if (result.ok) {
                        setNewTier(null);
                        router.refresh();
                      } else {
                        setMessage({ tone: "error", text: result.error });
                      }
                    })
                  }
                >
                  Ekle
                </button>
                <button
                  type="button"
                  className="btn btn-ghost py-2.5"
                  onClick={() => setNewTier(null)}
                >
                  Vazgeç
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn-ghost px-3 py-1.5 text-sm"
                onClick={() => setNewTier({ productId: product.id, min: "", max: "" })}
              >
                + Kademe ekle
              </button>
            )}
          </div>
        </section>
      ))}

      <section className="panel overflow-hidden">
        <div className="border-line border-b px-4 py-3">
          <h2 className="text-base font-semibold">Seçenek fiyat farkları</h2>
          <p className="text-ink-muted mt-1 text-sm">
            Adet başına fark, kademe fiyatının üzerine eklenir. Kalıp/kurulum bedeli sipariş
            başına bir kez alınır. Fark yoksa boş bırakın.
          </p>
        </div>

        <div className="divide-line-soft divide-y">
          {options.map((option) => (
            <div key={option.id} className="px-4 py-4">
              <div className="mb-3 flex items-center gap-2">
                <h3 className="text-sm font-semibold">{option.label}</h3>
                <span className="badge">{option.inputType === "MULTI" ? "çoklu" : "tekli"}</span>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                {option.values.map((value) => {
                  const draft = valueDrafts[value.id];
                  return (
                    <div
                      key={value.id}
                      className="border-line-soft bg-paper flex items-center gap-3 rounded-[6px] border px-3 py-2"
                    >
                      <span className="text-ink-soft min-w-0 flex-1 truncate text-sm">
                        {value.label}
                      </span>
                      <label className="flex items-center gap-1.5">
                        <span className="text-ink-muted text-xs">adet/₺</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          className="field spec w-24 px-2 py-1.5 text-sm"
                          placeholder="0,00"
                          value={draft.unitPriceDelta}
                          onChange={(event) =>
                            setValueDrafts((prev) => ({
                              ...prev,
                              [value.id]: {
                                ...prev[value.id],
                                unitPriceDelta: event.target.value,
                              },
                            }))
                          }
                          aria-label={`${value.label} adet başına fark`}
                        />
                      </label>
                      <label className="flex items-center gap-1.5">
                        <span className="text-ink-muted text-xs">kalıp/₺</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          className="field spec w-24 px-2 py-1.5 text-sm"
                          placeholder="0,00"
                          value={draft.setupFee}
                          onChange={(event) =>
                            setValueDrafts((prev) => ({
                              ...prev,
                              [value.id]: { ...prev[value.id], setupFee: event.target.value },
                            }))
                          }
                          aria-label={`${value.label} kalıp bedeli`}
                        />
                      </label>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="border-line bg-paper-raised sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
        <p className="text-ink-muted text-sm">
          {emptyTierCount > 0
            ? `${emptyTierCount} kademe hâlâ boş — bu adetlerde site teklif formuna yönlendirir.`
            : "Tüm kademelerde fiyat girili."}
        </p>
        <div className="flex items-center gap-3">
          {message && (
            <span
              className={`text-sm ${message.tone === "ok" ? "text-sage-600" : "text-flame-600"}`}
              role="status"
            >
              {message.text}
            </span>
          )}
          <button type="button" className="btn btn-primary" onClick={handleSave} disabled={pending}>
            {pending ? "Kaydediliyor…" : "Fiyatları kaydet"}
          </button>
        </div>
      </div>
    </div>
  );
}
