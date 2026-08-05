"use client";

import { useActionState, useState } from "react";
import Link from "next/link";

import { saveProduct, type ProductFormState } from "../actions";

export type ProductFormValues = {
  id?: string;
  name: string;
  slug: string;
  kind: string;
  hookType: string | null;
  /** Yaka ipinde boy (cm), kartta genişlik (mm) */
  sizePrimary: string;
  /** Sadece kartta: yükseklik (mm) */
  sizeSecondary: string;
  summary: string;
  description: string;
  minQuantity: number;
  quantityStep: number;
  sortOrder: number;
  isActive: boolean;
  selectedOptionIds: string[];
  optionalOptionIds: string[];
};

export type OptionChoice = {
  id: string;
  label: string;
  code: string;
  valueCount: number;
};

const initialState: ProductFormState = {};

export function ProductForm({
  values,
  options,
}: {
  values: ProductFormValues;
  options: OptionChoice[];
}) {
  const [state, formAction, pending] = useActionState(saveProduct, initialState);
  const [kind, setKind] = useState(values.kind);
  const [selected, setSelected] = useState<string[]>(values.selectedOptionIds);
  const [optional, setOptional] = useState<string[]>(values.optionalOptionIds);

  const isLanyard = kind === "LANYARD";

  function toggleOption(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  return (
    <form action={formAction} className="space-y-6">
      {values.id && <input type="hidden" name="id" value={values.id} />}

      <section className="panel px-5 py-5">
        <h2 className="mb-4 text-base font-semibold">Temel bilgiler</h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor="name">
              Ürün adı
            </label>
            <input id="name" name="name" required className="field" defaultValue={values.name} />
          </div>
          <div>
            <label className="field-label" htmlFor="slug">
              Adres (slug)
            </label>
            <input
              id="slug"
              name="slug"
              required
              className="field spec"
              defaultValue={values.slug}
              placeholder="tek-kanca-yaka-ipi"
            />
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor="kind">
              Ürün tipi
            </label>
            <select
              id="kind"
              name="kind"
              className="field"
              value={kind}
              onChange={(event) => setKind(event.target.value)}
            >
              <option value="LANYARD">Yaka ipi</option>
              <option value="CARD">Kart</option>
              <option value="SERVICE">Hizmet</option>
            </select>
          </div>

          {isLanyard && (
            <div>
              <label className="field-label" htmlFor="hookType">
                Kanca
              </label>
              <select
                id="hookType"
                name="hookType"
                className="field"
                defaultValue={values.hookType ?? ""}
              >
                <option value="">Belirtilmedi</option>
                <option value="SINGLE">Tek kanca</option>
                <option value="DOUBLE">Çift kanca</option>
              </select>
            </div>
          )}
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="field-label" htmlFor="sizePrimary">
              {isLanyard ? "Boy (cm)" : "Genişlik (mm)"}
            </label>
            <input
              id="sizePrimary"
              name="sizePrimary"
              className="field spec"
              inputMode="decimal"
              defaultValue={values.sizePrimary}
              placeholder={isLanyard ? "90" : "100"}
            />
            {isLanyard && (
              <p className="text-ink-muted mt-1 text-xs">
                İp genişliği ayrı bir seçenektir, burada girilmez.
              </p>
            )}
          </div>

          {!isLanyard && (
            <div>
              <label className="field-label" htmlFor="sizeSecondary">
                Yükseklik (mm)
              </label>
              <input
                id="sizeSecondary"
                name="sizeSecondary"
                className="field spec"
                inputMode="decimal"
                defaultValue={values.sizeSecondary}
                placeholder="140"
              />
            </div>
          )}
        </div>

        <div className="mt-4">
          <label className="field-label" htmlFor="summary">
            Kısa açıklama (ürün kartında görünür)
          </label>
          <input id="summary" name="summary" className="field" defaultValue={values.summary} />
        </div>

        <div className="mt-4">
          <label className="field-label" htmlFor="description">
            Uzun açıklama
          </label>
          <textarea
            id="description"
            name="description"
            rows={4}
            className="field resize-y"
            defaultValue={values.description}
          />
        </div>
      </section>

      <section className="panel px-5 py-5">
        <h2 className="mb-4 text-base font-semibold">Sipariş kuralları</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="field-label" htmlFor="minQuantity">
              Minimum adet
            </label>
            <input
              id="minQuantity"
              name="minQuantity"
              type="number"
              min={1}
              required
              className="field spec"
              defaultValue={values.minQuantity}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="quantityStep">
              Adet artışı
            </label>
            <input
              id="quantityStep"
              name="quantityStep"
              type="number"
              min={1}
              required
              className="field spec"
              defaultValue={values.quantityStep}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="sortOrder">
              Sıra
            </label>
            <input
              id="sortOrder"
              name="sortOrder"
              type="number"
              className="field spec"
              defaultValue={values.sortOrder}
            />
          </div>
        </div>

        <label className="text-ink-soft mt-4 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="isActive"
            className="accent-flame-500 size-4"
            defaultChecked={values.isActive}
          />
          Satışta (pasif ürün sitede görünmez)
        </label>
      </section>

      <section className="panel px-5 py-5">
        <h2 className="text-base font-semibold">Seçenekler</h2>
        <p className="text-ink-muted mt-1 mb-4 text-sm">
          Bu üründe müşteriye sorulacak seçenekler. Zorunlu olmayan seçenekler boş bırakılabilir —
          örneğin yaka poşeti sadece ofset kartta ve opsiyonel olarak sorulur.
        </p>

        <div className="space-y-2">
          {options.map((option) => {
            const isSelected = selected.includes(option.id);
            return (
              <div
                key={option.id}
                className={`rounded-[6px] border px-3 py-2.5 transition-colors ${
                  isSelected ? "border-flame-500 bg-flame-50" : "border-line bg-paper"
                }`}
              >
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex min-w-0 flex-1 items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="accent-flame-500 size-4"
                      checked={isSelected}
                      onChange={() => toggleOption(option.id)}
                    />
                    <span className="font-medium">{option.label}</span>
                    <span className="badge spec">{option.code}</span>
                    <span className="badge spec">{option.valueCount} değer</span>
                  </label>

                  {isSelected && (
                    <label className="text-ink-soft flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="accent-flame-500 size-4"
                        checked={optional.includes(option.id)}
                        onChange={(event) =>
                          setOptional((prev) =>
                            event.target.checked
                              ? [...prev, option.id]
                              : prev.filter((x) => x !== option.id),
                          )
                        }
                      />
                      opsiyonel
                    </label>
                  )}
                </div>

                {isSelected && <input type="hidden" name="optionIds" value={option.id} />}
                {isSelected && optional.includes(option.id) && (
                  <input type="hidden" name="optionalOptionIds" value={option.id} />
                )}
              </div>
            );
          })}
        </div>

        <p className="text-ink-muted mt-4 text-sm">
          Yeni seçenek grubu eklemek için{" "}
          <Link href="/yonetim/secenekler" className="text-flame-600 underline">
            Seçenekler
          </Link>{" "}
          ekranını kullanın.
        </p>
      </section>

      {state.error && (
        <p className="border-flame-100 bg-flame-50 text-flame-700 rounded-[6px] border px-3 py-2 text-sm">
          {state.error}
        </p>
      )}
      {state.success && (
        <p className="border-sage-500/25 bg-sage-50 text-sage-600 rounded-[6px] border px-3 py-2 text-sm">
          {state.success}
        </p>
      )}

      <div className="flex items-center justify-end gap-3">
        <Link href="/yonetim/urunler" className="btn btn-ghost">
          Vazgeç
        </Link>
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Kaydediliyor…" : "Ürünü kaydet"}
        </button>
      </div>
    </form>
  );
}
