"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";

import { FileUpload, type UploadedFile } from "@/components/file-upload";
import { formatKurus, toKurus } from "@/lib/money";
import { calculateOrderTotals, resolveTier } from "@/lib/pricing";
import { convertQuoteToOrder } from "../../actions";

export type ConvertProduct = {
  id: string;
  name: string;
  sizeLabel: string | null;
  minQuantity: number;
  tiers: Array<{
    minQuantity: number;
    maxQuantity: number | null;
    unitPrice: number;
    requiresQuote: boolean;
  }>;
  options: Array<{
    code: string;
    label: string;
    isRequired: boolean;
    values: Array<{
      code: string;
      label: string;
      unitPriceDelta: number;
      setupFee: number;
      isDefault: boolean;
    }>;
  }>;
};

type Address = {
  recipient: string;
  phone: string;
  city: string;
  district: string;
  line: string;
  postCode: string;
};

type Line = {
  key: number;
  productId: string;
  quantity: string;
  /** optionCode → valueCode ("" = seçilmedi) */
  options: Record<string, string>;
  unitPrice: string;
  setupFee: string;
  /** Yönetici fiyatı elle değiştirdiyse öneri artık üzerine yazmaz */
  priceTouched: boolean;
  design: UploadedFile | null;
};

/** "1.234,50" ya da "1234.5" → sayı; boş/hatalıysa NaN */
function parseAmount(value: string) {
  const clean = value.trim().replace(/\s/g, "");
  if (!clean) return NaN;
  const normalized = clean.includes(",") ? clean.replace(/\./g, "").replace(",", ".") : clean;
  return Number(normalized);
}

const fmtInput = (value: number) => value.toFixed(2).replace(".", ",");

function defaultOptions(product: ConvertProduct | undefined) {
  const result: Record<string, string> = {};
  for (const option of product?.options ?? []) {
    const preferred = option.values.find((value) => value.isDefault) ?? option.values[0];
    result[option.code] =
      option.isRequired && preferred ? preferred.code : preferred?.isDefault ? preferred.code : "";
  }
  return result;
}

/** Kademe fiyatı + seçenek farkları; kademede fiyat yoksa null */
function suggestion(product: ConvertProduct | undefined, line: Line) {
  if (!product) return null;
  const quantity = Number(line.quantity);
  if (!Number.isFinite(quantity) || quantity < 1) return null;
  const tier = resolveTier(product.tiers, quantity);
  let unit = tier && Number(tier.unitPrice) > 0 ? Number(tier.unitPrice) : null;
  let setup = 0;
  for (const option of product.options) {
    const value = option.values.find((candidate) => candidate.code === line.options[option.code]);
    if (!value) continue;
    if (unit !== null) unit += value.unitPriceDelta;
    setup += value.setupFee;
  }
  return { unit, setup, quoteTier: Boolean(tier?.requiresQuote) };
}

function withSuggestion(product: ConvertProduct | undefined, line: Line): Line {
  if (line.priceTouched) return line;
  const hint = suggestion(product, line);
  return {
    ...line,
    unitPrice: hint?.unit ? fmtInput(hint.unit) : "",
    setupFee: fmtInput(hint?.setup ?? 0),
  };
}

let nextKey = 1;

export function ConvertForm({
  quoteId,
  products,
  defaultQuantity,
  defaultNote,
  taxRate,
  shippingRates,
  defaultAddress,
  recipientName,
  recipientPhone,
}: {
  quoteId: string;
  products: ConvertProduct[];
  defaultQuantity: number | null;
  defaultNote: string;
  taxRate: number;
  shippingRates: Array<{ minSubtotal: number; maxSubtotal: number | null; fee: number }>;
  defaultAddress: Address | null;
  recipientName: string;
  recipientPhone: string;
}) {
  const router = useRouter();
  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const newLine = (productId = products[0]?.id ?? ""): Line => {
    const product = productById.get(productId);
    return withSuggestion(product, {
      key: nextKey++,
      productId,
      quantity: String(defaultQuantity ?? product?.minQuantity ?? 50),
      options: defaultOptions(product),
      unitPrice: "",
      setupFee: "0,00",
      priceTouched: false,
      design: null,
    });
  };

  const [lines, setLines] = useState<Line[]>(() => [newLine()]);
  const [shippingMode, setShippingMode] = useState<"auto" | "manual">("auto");
  const [shippingManual, setShippingManual] = useState("0,00");
  const [withAddress, setWithAddress] = useState(Boolean(defaultAddress));
  const [address, setAddress] = useState<Address>(
    defaultAddress ?? {
      recipient: recipientName,
      phone: recipientPhone,
      city: "",
      district: "",
      line: "",
      postCode: "",
    },
  );
  const [note, setNote] = useState(defaultNote);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function updateLine(key: number, change: (line: Line) => Line) {
    setLines((current) => current.map((line) => (line.key === key ? change(line) : line)));
  }

  // ---------------------------------------------------------- toplamlar
  const lineTotals = lines.map((line) => {
    const unit = parseAmount(line.unitPrice);
    const setup = parseAmount(line.setupFee || "0");
    const quantity = Number(line.quantity);
    if (!Number.isFinite(unit) || !Number.isFinite(setup) || !Number.isFinite(quantity))
      return null;
    return toKurus(unit) * quantity + toKurus(setup);
  });
  const valid = lineTotals.every((total) => total !== null && total > 0);
  const subtotal = lineTotals.reduce<number>((sum, total) => sum + (total ?? 0), 0);
  const autoShipping = (() => {
    const lira = subtotal / 100;
    const rate = shippingRates.find(
      (candidate) =>
        lira >= candidate.minSubtotal &&
        (candidate.maxSubtotal === null || lira <= candidate.maxSubtotal),
    );
    return rate ? toKurus(rate.fee) : 0;
  })();
  const manualShipping = parseAmount(shippingManual);
  const shipping =
    shippingMode === "auto"
      ? autoShipping
      : Number.isFinite(manualShipping)
        ? toKurus(manualShipping)
        : 0;
  const totals = calculateOrderTotals({
    lineTotals: lineTotals.map((total) => total ?? 0),
    shippingCost: shipping,
    taxRate,
  });

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await convertQuoteToOrder({
        quoteId,
        items: lines.map((line) => ({
          productId: line.productId,
          quantity: Number(line.quantity),
          unitPrice: parseAmount(line.unitPrice),
          setupFee: parseAmount(line.setupFee || "0"),
          options: Object.entries(line.options)
            .filter(([, valueCode]) => valueCode)
            .map(([optionCode, valueCode]) => ({ optionCode, valueCode })),
          designUploadId: line.design?.id,
        })),
        shippingCost: shippingMode === "auto" ? null : manualShipping,
        address: withAddress ? address : null,
        customerNote: note,
      });
      if (result.ok) router.push(`/yonetim/siparisler/${result.orderId}`);
      else setError(result.error);
    });
  }

  if (products.length === 0) {
    return <p className="panel px-5 py-8 text-center text-sm">Satışta ürün yok.</p>;
  }

  return (
    <form onSubmit={submit} className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-4">
        {lines.map((line, index) => {
          const product = productById.get(line.productId);
          const hint = suggestion(product, line);
          const quantity = Number(line.quantity);
          return (
            <section key={line.key} className="panel space-y-4 px-5 py-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold">{index + 1}. kalem</h2>
                {lines.length > 1 && (
                  <button
                    type="button"
                    className="text-flame-600 text-sm hover:underline"
                    onClick={() =>
                      setLines((current) => current.filter((item) => item.key !== line.key))
                    }
                  >
                    Kalemi kaldır
                  </button>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
                <div>
                  <label className="field-label" htmlFor={`product-${line.key}`}>
                    Ürün
                  </label>
                  <select
                    id={`product-${line.key}`}
                    className="field"
                    value={line.productId}
                    onChange={(event) => {
                      const next = productById.get(event.target.value);
                      updateLine(line.key, (current) =>
                        withSuggestion(next, {
                          ...current,
                          productId: event.target.value,
                          options: defaultOptions(next),
                          priceTouched: false,
                        }),
                      );
                    }}
                  >
                    {products.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                        {item.sizeLabel ? ` · ${item.sizeLabel}` : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="field-label" htmlFor={`qty-${line.key}`}>
                    Adet
                  </label>
                  <input
                    id={`qty-${line.key}`}
                    type="number"
                    min={1}
                    className="field spec"
                    value={line.quantity}
                    onChange={(event) =>
                      updateLine(line.key, (current) =>
                        withSuggestion(product, { ...current, quantity: event.target.value }),
                      )
                    }
                    required
                  />
                </div>
              </div>
              {product && quantity > 0 && quantity < product.minQuantity && (
                <p className="text-amber-line -mt-2 text-xs">
                  Sitedeki minimum {product.minQuantity} adet; teklifte daha azına izin veriliyor.
                </p>
              )}

              {product && product.options.length > 0 && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {product.options.map((option) => (
                    <div key={option.code}>
                      <label className="field-label" htmlFor={`${option.code}-${line.key}`}>
                        {option.label}
                        {!option.isRequired && " (isteğe bağlı)"}
                      </label>
                      <select
                        id={`${option.code}-${line.key}`}
                        className="field"
                        value={line.options[option.code] ?? ""}
                        onChange={(event) =>
                          updateLine(line.key, (current) =>
                            withSuggestion(product, {
                              ...current,
                              options: { ...current.options, [option.code]: event.target.value },
                            }),
                          )
                        }
                        required={option.isRequired}
                      >
                        {!option.isRequired && <option value="">Yok</option>}
                        {option.values.map((value) => (
                          <option key={value.code} value={value.code}>
                            {value.label}
                            {value.unitPriceDelta > 0 &&
                              ` (+${fmtInput(value.unitPriceDelta)} ₺/adet)`}
                            {value.setupFee > 0 && ` (+${fmtInput(value.setupFee)} ₺ kurulum)`}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="field-label" htmlFor={`price-${line.key}`}>
                    Birim fiyat (₺, KDV hariç)
                  </label>
                  <input
                    id={`price-${line.key}`}
                    className="field spec"
                    inputMode="decimal"
                    value={line.unitPrice}
                    onChange={(event) =>
                      updateLine(line.key, (current) => ({
                        ...current,
                        unitPrice: event.target.value,
                        priceTouched: true,
                      }))
                    }
                    placeholder="0,00"
                    required
                  />
                  <p className="text-ink-muted mt-1 text-xs">
                    {hint?.unit ? (
                      <>
                        Liste fiyatı: <span className="spec">{fmtInput(hint.unit)} ₺</span>
                        {line.priceTouched && (
                          <button
                            type="button"
                            className="text-flame-600 ml-2 hover:underline"
                            onClick={() =>
                              updateLine(line.key, (current) =>
                                withSuggestion(product, { ...current, priceTouched: false }),
                              )
                            }
                          >
                            listeye dön
                          </button>
                        )}
                      </>
                    ) : (
                      "Bu adette liste fiyatı yok — teklif fiyatını girin."
                    )}
                  </p>
                </div>
                <div>
                  <label className="field-label" htmlFor={`setup-${line.key}`}>
                    Kurulum / kalıp bedeli (₺, sipariş başına)
                  </label>
                  <input
                    id={`setup-${line.key}`}
                    className="field spec"
                    inputMode="decimal"
                    value={line.setupFee}
                    onChange={(event) =>
                      updateLine(line.key, (current) => ({
                        ...current,
                        setupFee: event.target.value,
                        priceTouched: true,
                      }))
                    }
                  />
                </div>
              </div>

              <div>
                <p className="field-label">Tasarım dosyası (isteğe bağlı)</p>
                {line.design ? (
                  <div className="border-line flex items-center justify-between gap-3 rounded-[6px] border px-3 py-2 text-sm">
                    <span className="truncate">{line.design.originalName}</span>
                    <button
                      type="button"
                      className="text-ink-muted hover:underline"
                      onClick={() =>
                        updateLine(line.key, (current) => ({ ...current, design: null }))
                      }
                    >
                      Kaldır
                    </button>
                  </div>
                ) : (
                  <FileUpload
                    kind="DESIGN"
                    label="Müşterinin gönderdiği dosyayı yükle"
                    onUploaded={(file) =>
                      updateLine(line.key, (current) => ({ ...current, design: file }))
                    }
                  />
                )}
              </div>

              <p className="text-ink-soft text-right text-sm">
                Kalem toplamı:{" "}
                <span className="spec text-ink font-medium">
                  {lineTotals[index] !== null ? formatKurus(lineTotals[index]!) : "—"}
                </span>
              </p>
            </section>
          );
        })}

        <button
          type="button"
          className="btn btn-ghost w-full"
          onClick={() => setLines((current) => [...current, newLine()])}
        >
          + Kalem ekle
        </button>

        <section className="panel space-y-3 px-5 py-5">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              className="accent-flame-500 size-4"
              checked={withAddress}
              onChange={(event) => setWithAddress(event.target.checked)}
            />
            Teslimat adresini şimdi gir
          </label>
          {withAddress ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {(
                [
                  ["recipient", "Alıcı"],
                  ["phone", "Telefon"],
                  ["city", "İl"],
                  ["district", "İlçe"],
                ] as const
              ).map(([key, label]) => (
                <div key={key}>
                  <label className="field-label" htmlFor={`addr-${key}`}>
                    {label}
                  </label>
                  <input
                    id={`addr-${key}`}
                    className="field"
                    value={address[key]}
                    onChange={(event) => setAddress({ ...address, [key]: event.target.value })}
                    required
                  />
                </div>
              ))}
              <div className="sm:col-span-2">
                <label className="field-label" htmlFor="addr-line">
                  Açık adres
                </label>
                <textarea
                  id="addr-line"
                  className="field min-h-20"
                  value={address.line}
                  onChange={(event) => setAddress({ ...address, line: event.target.value })}
                  required
                />
              </div>
            </div>
          ) : (
            <p className="text-ink-muted text-sm">
              Adres girilmezse kargodan önce müşteriyle teyit edin; sipariş ekranında uyarı çıkar.
            </p>
          )}
        </section>

        <section className="panel px-5 py-5">
          <label className="field-label" htmlFor="order-note">
            Sipariş notu
          </label>
          <textarea
            id="order-note"
            className="field min-h-20"
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </section>
      </div>

      <aside className="panel sticky top-24 space-y-4 px-4 py-4">
        <h2 className="text-base font-semibold">Özet</h2>

        <div className="space-y-2 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="shipping"
              className="accent-flame-500"
              checked={shippingMode === "auto"}
              onChange={() => setShippingMode("auto")}
            />
            Kargo kurallarından: <span className="spec">{formatKurus(autoShipping)}</span>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="shipping"
              className="accent-flame-500"
              checked={shippingMode === "manual"}
              onChange={() => setShippingMode("manual")}
            />
            Elle gir
          </label>
          {shippingMode === "manual" && (
            <input
              className="field spec"
              inputMode="decimal"
              value={shippingManual}
              onChange={(event) => setShippingManual(event.target.value)}
              aria-label="Kargo ücreti"
            />
          )}
        </div>

        <dl className="border-line space-y-1.5 border-t pt-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-ink-soft">Ara toplam</dt>
            <dd className="spec">{formatKurus(totals.subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-ink-soft">Kargo</dt>
            <dd className="spec">{formatKurus(totals.shippingCost)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-ink-soft">KDV (%{taxRate})</dt>
            <dd className="spec">{formatKurus(totals.taxAmount)}</dd>
          </div>
          <div className="border-line flex justify-between border-t pt-1.5 font-semibold">
            <dt>Genel toplam</dt>
            <dd className="spec">{formatKurus(totals.grandTotal)}</dd>
          </div>
        </dl>

        {error && <p className="text-flame-600 text-sm">{error}</p>}

        <button type="submit" className="btn btn-primary w-full" disabled={!valid || pending}>
          {pending ? "Oluşturuluyor…" : "Siparişi oluştur"}
        </button>
        <p className="text-ink-muted text-xs">
          Sipariş “Ödeme bekleniyor” olarak açılır, teklif “Kazanıldı” olur ve müşteriye sipariş
          özeti ile ödeme bilgileri e-postayla gider.
        </p>
      </aside>
    </form>
  );
}
