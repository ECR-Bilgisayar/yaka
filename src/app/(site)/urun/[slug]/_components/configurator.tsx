"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { addToCart } from "@/app/(site)/sepet/actions";
import { track } from "@/lib/analytics";

import { calculatePrice, type SelectedOptionInput } from "@/lib/pricing";
import { formatKurus, toKurus } from "@/lib/money";
import { FileUpload, formatBytes, type UploadedFile } from "@/components/file-upload";
import { DESIGN_ACCEPT_ATTR, isPreviewableType } from "@/lib/storage-constants";
import { renderPdfFirstPageToDataUrl } from "@/lib/pdf-preview";
import { Lanyard3D } from "@/components/lanyard-3d";
import { LivePreview, type PreviewDesign } from "./live-preview";

export type ConfiguratorProduct = {
  id: string;
  slug: string;
  name: string;
  kind: string;
  summary: string | null;
  description: string | null;
  sizeLabel: string | null;
  printWidthMm: number | null;
  printHeightMm: number | null;
  minQuantity: number;
  quantityStep: number;
  tiers: Array<{
    minQuantity: number;
    maxQuantity: number | null;
    unitPrice: number;
    requiresQuote: boolean;
  }>;
  options: Array<{
    id: string;
    code: string;
    label: string;
    inputType: string;
    helpText: string | null;
    isRequired: boolean;
    values: Array<{
      id: string;
      code: string;
      label: string;
      unitPriceDelta: number;
      setupFee: number;
      isDefault: boolean;
    }>;
  }>;
};

export function Configurator({
  product,
  taxRate,
  discountRate,
  quoteAboveQuantity,
  pricesIncludeTax,
  productionDays,
  isLoggedIn,
  templates,
}: {
  product: ConfiguratorProduct;
  taxRate: number;
  discountRate: number | null;
  /** Panel: bu adedin üstü teklif formuna yönlendirilir */
  quoteAboveQuantity: number | null;
  /** Panel: birim fiyatlar KDV dahil gösterilsin */
  pricesIncludeTax: boolean;
  productionDays: number | null;
  isLoggedIn: boolean;
  templates: Array<{
    id: string;
    title: string;
    fileUrl: string;
    fileFormat: string;
    sizeLabel: string | null;
  }>;
}) {
  // Her seçenek grubu için seçili değer kodları. Çoklu grupta birden fazla olabilir.
  const [selection, setSelection] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(
      product.options.map((option) => {
        const defaults = option.values.filter((value) => value.isDefault).map((v) => v.code);
        if (defaults.length > 0) return [option.code, defaults];
        // Zorunlu tek seçimli grupta ilk değeri seçili başlat
        if (option.isRequired && option.inputType !== "MULTI" && option.values[0]) {
          return [option.code, [option.values[0].code]];
        }
        return [option.code, []];
      }),
    ),
  );

  const [quantity, setQuantity] = useState(product.minQuantity);
  const [design, setDesign] = useState<UploadedFile | null>(null);
  const [note, setNote] = useState("");

  // PDF'ler tarayıcıda doğrudan görüntülenemediği için ilk sayfa render edilip
  // ayrı bir PNG olarak tutulur; siparişe eklenen dosya (design.url) değişmez.
  const isPdfDesign = design?.mimeType === "application/pdf";
  const [pdfPreview, setPdfPreview] = useState<{ source: string; dataUrl: string | null } | null>(
    null,
  );

  useEffect(() => {
    if (!design || design.mimeType !== "application/pdf") return;
    let cancelled = false;
    const source = design.url;
    renderPdfFirstPageToDataUrl(source).then((dataUrl) => {
      if (!cancelled) setPdfPreview({ source, dataUrl });
    });
    return () => {
      cancelled = true;
    };
  }, [design]);

  // Önizleme yalnızca şu anki dosyaya aitse geçerli; yeni dosyada sonuç gelene kadar "yükleniyor"
  const currentPdfPreview = isPdfDesign && pdfPreview?.source === design?.url ? pdfPreview : null;
  const pdfPreviewUrl = currentPdfPreview?.dataUrl ?? null;
  const pdfPreviewFailed = currentPdfPreview !== null && currentPdfPreview.dataUrl === null;

  const router = useRouter();
  const [adding, startAdding] = useTransition();
  const [cartError, setCartError] = useState<string | null>(null);

  const selectedOptions: SelectedOptionInput[] = useMemo(() => {
    const result: SelectedOptionInput[] = [];
    for (const option of product.options) {
      for (const code of selection[option.code] ?? []) {
        const value = option.values.find((v) => v.code === code);
        if (!value) continue;
        result.push({
          optionCode: option.code,
          optionLabel: option.label,
          valueCode: value.code,
          valueLabel: value.label,
          unitPriceDelta: value.unitPriceDelta,
          setupFee: value.setupFee,
        });
      }
    }
    return result;
  }, [product.options, selection]);

  const breakdown = useMemo(
    () =>
      calculatePrice({
        quantity,
        minQuantity: product.minQuantity,
        tiers: product.tiers,
        selectedOptions,
        discountRate,
        quoteAboveQuantity,
      }),
    [
      quantity,
      product.minQuantity,
      product.tiers,
      selectedOptions,
      discountRate,
      quoteAboveQuantity,
    ],
  );

  // Fiyat gösterilemiyorsa teklif formuna yönlendiriyoruz — uydurma fiyat yok
  const priceUnavailable =
    breakdown.missingTiers || breakdown.requiresQuote || breakdown.baseUnitPrice === 0;

  const taxAmount = Math.round((breakdown.lineTotal * taxRate) / 100);
  const grandTotal = breakdown.lineTotal + taxAmount;

  // Kademe değişince birim fiyatta kısa flaş
  const [flash, setFlash] = useState(false);
  const previousTierRef = useRef<number | null>(null);
  useEffect(() => {
    const current = breakdown.appliedTier?.minQuantity ?? null;
    if (previousTierRef.current !== null && previousTierRef.current !== current) {
      setFlash(true);
      const timer = setTimeout(() => setFlash(false), 450);
      return () => clearTimeout(timer);
    }
    previousTierRef.current = current;
  }, [breakdown.appliedTier?.minQuantity]);

  const isDoubleHook =
    product.slug.includes("cift") || product.name.toLocaleLowerCase("tr").includes("çift");

  const widthOption = selection["width"]?.[0];
  const strapWidthMm = widthOption ? Number(widthOption.replace(/[^\d]/g, "")) || 20 : 20;
  const hasPouch = (selection["card_pouch"] ?? []).includes("yes");

  const previewDesign: PreviewDesign | null = design
    ? {
        url: isPdfDesign && pdfPreviewUrl ? pdfPreviewUrl : design.url,
        widthPx: design.widthPx,
        heightPx: design.heightPx,
        isPreviewable: isPdfDesign
          ? pdfPreviewUrl !== null
          : isPreviewableType(design.mimeType),
        originalName: design.originalName,
      }
    : null;
  const pdfPreviewLoading = isPdfDesign && !pdfPreviewUrl && !pdfPreviewFailed;

  const quantityPresets = [
    product.minQuantity,
    ...product.tiers.map((tier) => tier.minQuantity).filter((min) => min > product.minQuantity),
  ].slice(0, 5);

  function toggleValue(optionCode: string, inputType: string, valueCode: string) {
    setSelection((prev) => {
      const current = prev[optionCode] ?? [];
      if (inputType === "MULTI") {
        return {
          ...prev,
          [optionCode]: current.includes(valueCode)
            ? current.filter((code) => code !== valueCode)
            : [...current, valueCode],
        };
      }
      return { ...prev, [optionCode]: current[0] === valueCode ? [] : [valueCode] };
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_400px] lg:items-start">
      <div className="space-y-5">
        {product.options.map((option) => (
          <section key={option.id} className="panel px-5 py-4">
            <div className="flex flex-wrap items-baseline gap-2">
              <h2 className="font-semibold">{option.label}</h2>
              {!option.isRequired && <span className="badge">isteğe bağlı</span>}
            </div>
            {option.helpText && <p className="text-ink-muted mt-1 text-sm">{option.helpText}</p>}

            <div className="mt-3 flex flex-wrap gap-2">
              {option.values.map((value) => {
                const active = (selection[option.code] ?? []).includes(value.code);
                return (
                  <button
                    key={value.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleValue(option.code, option.inputType, value.code)}
                    className={`rounded-[6px] border px-3.5 py-2 text-sm transition-colors ${
                      active
                        ? "border-flame-500 bg-flame-50 text-flame-700 font-medium"
                        : "border-line bg-paper-raised text-ink-soft hover:border-ink-muted"
                    }`}
                  >
                    {value.label}
                    {value.unitPriceDelta > 0 && (
                      <span className="spec text-ink-muted ml-1.5 text-xs">
                        +{formatKurus(toKurus(value.unitPriceDelta))}
                      </span>
                    )}
                    {value.setupFee > 0 && (
                      <span className="spec text-ink-muted ml-1.5 text-xs">
                        +{formatKurus(toKurus(value.setupFee))} sabit
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        ))}

        <section className="panel px-5 py-4">
          <h2 className="font-semibold">Adet</h2>
          <p className="text-ink-muted mt-1 text-sm">
            Minimum {product.minQuantity} adet.
            {quantityPresets.length > 1 &&
              " Hazır seçenekler fiyat kademelerinin başladığı adetlerdir; istediğiniz adedi kutuya yazabilirsiniz."}
          </p>

          <div className="mt-3 flex flex-wrap gap-2">
            {quantityPresets.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setQuantity(preset)}
                className={`spec rounded-[6px] border px-3.5 py-2 text-sm transition-colors ${
                  quantity === preset
                    ? "border-flame-500 bg-flame-50 text-flame-700 font-medium"
                    : "border-line bg-paper-raised text-ink-soft hover:border-ink-muted"
                }`}
              >
                {preset.toLocaleString("tr-TR")}
              </button>
            ))}
          </div>

          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              className="btn btn-ghost h-11 w-11 p-0 text-lg"
              aria-label="Adet azalt"
              onClick={() =>
                setQuantity((q) => Math.max(product.minQuantity, q - product.quantityStep))
              }
            >
              −
            </button>
            <input
              type="number"
              className="field spec max-w-32 text-center"
              min={product.minQuantity}
              step={product.quantityStep}
              value={quantity}
              onChange={(event) => setQuantity(Math.max(1, Number(event.target.value) || 0))}
              onBlur={() => setQuantity((q) => Math.max(product.minQuantity, q))}
              aria-label="Adet"
            />
            <button
              type="button"
              className="btn btn-ghost h-11 w-11 p-0 text-lg"
              aria-label="Adet artır"
              onClick={() => setQuantity((q) => q + product.quantityStep)}
            >
              +
            </button>
          </div>

          {breakdown.belowMinimum && (
            <p className="text-flame-600 mt-2 text-sm">
              Bu üründe en az {product.minQuantity} adet sipariş verilebilir.
            </p>
          )}
        </section>

        <section className="panel px-5 py-4">
          <h2 className="font-semibold">Tasarımınız</h2>
          <p className="text-ink-muted mt-1 text-sm">
            PDF, AI, EPS, PSD, PNG, JPG veya TIFF. Ölçüsü doğru olsun diye önce şablonu indirin.{" "}
            <Link href="/tasarim-rehberi" className="text-flame-600 underline underline-offset-2">
              Tasarım rehberi
            </Link>
          </p>

          {templates.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {templates.map((template) => (
                <a
                  key={template.id}
                  href={template.fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="border-line bg-paper hover:border-flame-500 flex items-center gap-2 rounded-[6px] border px-3 py-2 text-sm transition-colors"
                >
                  <span className="badge spec">{template.fileFormat}</span>
                  <span>{template.title}</span>
                  {template.sizeLabel && (
                    <span className="text-ink-muted spec text-xs">{template.sizeLabel}</span>
                  )}
                </a>
              ))}
            </div>
          )}

          <div className="border-line-soft bg-paper mt-3 rounded-[6px] border border-dashed px-4 py-5">
            {design ? (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{design.originalName}</p>
                    <p className="text-ink-muted spec text-xs">
                      {formatBytes(design.sizeBytes)}
                      {design.widthPx && ` · ${design.widthPx} × ${design.heightPx} px`}
                      {design.dpi && ` · ${design.dpi} DPI`}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="text-flame-600 text-sm hover:underline"
                    onClick={() => setDesign(null)}
                  >
                    Kaldır
                  </button>
                </div>

                {design.isValid === false && (
                  <p className="border-amber-line/30 text-ink-soft mt-3 rounded-[6px] border bg-[#fbf3e3] px-3 py-2 text-sm">
                    Dosyanın çözünürlüğü baskı için düşük görünüyor. Siparişi yine de verebilirsiniz
                    — üretim öncesi kontrol edip sizi arayacağız.
                  </p>
                )}
                {design.isValid === null && !isPdfDesign && (
                  <p className="text-ink-muted mt-3 text-sm">
                    Bu dosya tipinin ölçüsü tarayıcıda okunamıyor; üretim öncesi biz kontrol
                    edeceğiz.
                  </p>
                )}
                {pdfPreviewLoading && (
                  <p className="text-ink-muted mt-3 text-sm">PDF önizleniyor…</p>
                )}
                {pdfPreviewFailed && (
                  <p className="text-ink-muted mt-3 text-sm">
                    Bu PDF&apos;in önizlemesi oluşturulamadı; üretim öncesi biz kontrol edeceğiz.
                  </p>
                )}
              </div>
            ) : isLoggedIn ? (
              <div className="text-center">
                <p className="text-ink-muted mb-3 text-sm">
                  Tasarımınızı yükleyin, sağda ürünün üzerinde görün.
                </p>
                <FileUpload
                  kind="DESIGN"
                  accept={DESIGN_ACCEPT_ATTR}
                  label="Tasarım dosyası seç"
                  onUploaded={setDesign}
                />
              </div>
            ) : (
              <div className="text-center">
                <p className="text-ink-soft text-sm">
                  Tasarım yüklemek için giriş yapmanız gerekiyor.
                </p>
                <div className="mt-3 flex justify-center gap-2">
                  <Link href={`/giris?devam=/urun/${product.slug}`} className="btn btn-ghost">
                    Giriş yap
                  </Link>
                  <Link href="/kayit" className="btn btn-primary">
                    Kayıt ol
                  </Link>
                </div>
              </div>
            )}
          </div>

          <div className="mt-4">
            <label className="field-label" htmlFor="note">
              Sipariş notu (isteğe bağlı)
            </label>
            <textarea
              id="note"
              rows={2}
              className="field resize-y"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Pantone kodu, özel istek…"
            />
          </div>
        </section>
      </div>

      <aside className="lg:sticky lg:top-6">
        <div className="panel overflow-hidden">
          <div className="bg-paper-sunken/60 border-line border-b">
            {product.kind === "LANYARD" ? (
              /* Yaka ipinde 3B model: tasarım gerçek şeridin üzerinde dönüyor */
              <div>
                <Lanyard3D
                  className="h-[400px] w-full"
                  widthMm={strapWidthMm}
                  textureUrl={previewDesign?.isPreviewable ? previewDesign.url : undefined}
                  fallback={
                    <div className="px-4 py-5">
                      <LivePreview
                        kind="LANYARD"
                        design={previewDesign}
                        strapWidthMm={strapWidthMm}
                        lengthCm={product.printWidthMm ? product.printWidthMm / 10 : null}
                        hookType={isDoubleHook ? "DOUBLE" : "SINGLE"}
                        cardWidthMm={null}
                        cardHeightMm={null}
                      />
                    </div>
                  }
                />
                <div className="text-ink-muted spec border-line-soft flex justify-center gap-5 border-t py-2.5 text-xs">
                  {product.printWidthMm && <span>boy {product.printWidthMm / 10} cm</span>}
                  <span>genişlik {strapWidthMm} mm</span>
                  {previewDesign && !previewDesign.isPreviewable && (
                    <span className="text-amber-line">önizlenemeyen dosya</span>
                  )}
                </div>
              </div>
            ) : (
              <div className="px-4 py-5">
                <LivePreview
                  kind={product.kind}
                  design={previewDesign}
                  strapWidthMm={strapWidthMm}
                  lengthCm={product.printWidthMm ? product.printWidthMm / 10 : null}
                  hookType={null}
                  cardWidthMm={product.printWidthMm}
                  cardHeightMm={product.printHeightMm}
                  withPouch={hasPouch}
                />
              </div>
            )}
          </div>

          <div className="px-4 py-4">
            {priceUnavailable ? (
              <div>
                <p className="font-medium">Bu seçim için fiyat teklifi veriyoruz</p>
                <p className="text-ink-muted mt-1 text-sm">
                  {breakdown.missingTiers || breakdown.baseUnitPrice === 0
                    ? "Bu ürünün fiyatları henüz yayınlanmadı."
                    : "Bu adet aralığında size özel fiyat çıkarıyoruz."}
                </p>
                <Link href="/teklif" className="btn btn-primary mt-3 w-full">
                  Teklif iste
                </Link>
              </div>
            ) : (
              <>
                <dl className="space-y-1.5 text-sm">
                  <div className="flex items-baseline justify-between">
                    <dt className="text-ink-soft">
                      Birim fiyat {pricesIncludeTax ? "(KDV dahil)" : "(KDV hariç)"}
                    </dt>
                    <dd className={`spec font-medium ${flash ? "tier-drop" : ""}`}>
                      {formatKurus(
                        pricesIncludeTax
                          ? Math.round(breakdown.unitPrice * (1 + taxRate / 100))
                          : breakdown.unitPrice,
                      )}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-ink-soft">Adet</dt>
                    <dd className="spec">{quantity.toLocaleString("tr-TR")}</dd>
                  </div>
                  {breakdown.setupTotal > 0 && (
                    <div className="flex justify-between">
                      <dt className="text-ink-soft">Kalıp / kurulum</dt>
                      <dd className="spec">{formatKurus(breakdown.setupTotal)}</dd>
                    </div>
                  )}
                  {breakdown.discountAmount > 0 && (
                    <div className="flex justify-between">
                      <dt className="text-ink-soft">Size özel indirim</dt>
                      <dd className="spec text-sage-600">
                        -{formatKurus(breakdown.discountAmount)}
                      </dd>
                    </div>
                  )}
                  <div className="border-line-soft flex justify-between border-t pt-1.5">
                    <dt className="text-ink-soft">KDV (%{taxRate})</dt>
                    <dd className="spec">{formatKurus(taxAmount)}</dd>
                  </div>
                </dl>

                <div className="border-line mt-3 flex items-baseline justify-between border-t pt-3">
                  <span className="font-semibold">Toplam</span>
                  <span className="spec text-xl font-bold">{formatKurus(grandTotal)}</span>
                </div>

                {nextTierHint(
                  product.tiers,
                  quantity,
                  breakdown.optionUnitDelta,
                  quoteAboveQuantity,
                )}

                {isLoggedIn ? (
                  <button
                    type="button"
                    className="btn btn-primary mt-4 w-full"
                    disabled={breakdown.belowMinimum || adding}
                    onClick={() => {
                      setCartError(null);
                      startAdding(async () => {
                        const result = await addToCart({
                          productId: product.id,
                          quantity,
                          options: selectedOptions.map((option) => ({
                            optionCode: option.optionCode,
                            optionLabel: option.optionLabel,
                            valueCode: option.valueCode,
                            valueLabel: option.valueLabel,
                          })),
                          designUploadId: design?.id ?? null,
                          customerNote: note,
                        });

                        if (result.ok) {
                          track({
                            name: "add_to_cart",
                            params: {
                              currency: "TRY",
                              value: breakdown.lineTotal / 100,
                              items: [
                                {
                                  item_id: product.slug,
                                  item_name: product.name,
                                  item_category: product.kind,
                                  price: breakdown.unitPrice / 100,
                                  quantity,
                                },
                              ],
                            },
                          });
                          router.push("/sepet");
                        } else setCartError(result.error);
                      });
                    }}
                  >
                    {adding ? "Ekleniyor…" : "Sepete ekle"}
                  </button>
                ) : (
                  <Link
                    href={`/giris?devam=/urun/${product.slug}`}
                    className="btn btn-primary mt-4 w-full"
                  >
                    Sipariş için giriş yapın
                  </Link>
                )}

                {cartError && (
                  <p className="text-flame-600 mt-2 text-center text-sm">{cartError}</p>
                )}
              </>
            )}

            {productionDays && (
              <p className="text-ink-muted border-line-soft mt-3 border-t pt-3 text-sm">
                Onaydan sonra <span className="spec">{productionDays}</span> iş gününde üretilir.
              </p>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

/** Bir üst kademeye ne kadar kaldığını ve birim fiyatın ne kadar düşeceğini gösterir */
function nextTierHint(
  tiers: ConfiguratorProduct["tiers"],
  quantity: number,
  optionDelta: number,
  quoteAboveQuantity: number | null,
) {
  const upcoming = tiers
    .filter(
      (tier) =>
        tier.minQuantity > quantity &&
        tier.unitPrice > 0 &&
        !tier.requiresQuote &&
        // Teklif eşiğinin üstündeki kademe sitede fiyatlanmıyor
        !(quoteAboveQuantity && tier.minQuantity > quoteAboveQuantity),
    )
    .sort((a, b) => a.minQuantity - b.minQuantity)[0];

  if (!upcoming) return null;

  const current = tiers
    .filter((tier) => tier.minQuantity <= quantity && tier.unitPrice > 0)
    .sort((a, b) => b.minQuantity - a.minQuantity)[0];

  // Üst kademe daha ucuz değilse müşteriyi adet artırmaya teşvik etmenin anlamı yok
  if (!current || upcoming.unitPrice >= current.unitPrice) return null;

  const currentUnit = toKurus(current.unitPrice) + optionDelta;
  const nextUnit = toKurus(upcoming.unitPrice) + optionDelta;
  const percent = Math.round(((currentUnit - nextUnit) / currentUnit) * 100);
  if (percent <= 0) return null;

  return (
    <p className="border-sage-500/25 bg-sage-50 text-sage-600 mt-3 rounded-[6px] border px-3 py-2 text-sm">
      <span className="spec">{upcoming.minQuantity.toLocaleString("tr-TR")}</span> adete çıkarsanız
      birim fiyat <span className="spec">%{percent}</span> düşüyor.
    </p>
  );
}
