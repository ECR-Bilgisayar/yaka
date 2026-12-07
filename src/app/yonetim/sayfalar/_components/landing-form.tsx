"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { deleteLandingPage, saveLandingPage } from "../actions";

export type LandingFormValues = {
  id?: string;
  slug: string;
  title: string;
  description: string;
  heading: string;
  intro: string;
  body: string;
  productKind: "" | "LANYARD" | "CARD" | "SERVICE";
  showPriceTable: boolean;
  faqsText: string;
  isActive: boolean;
  sortOrder: number;
};

/** Google'ın sonuçta göstermeye yatkın olduğu yaklaşık uzunluklar */
const TITLE_IDEAL = 60;
const DESCRIPTION_IDEAL = 155;

function Counter({ value, ideal }: { value: string; ideal: number }) {
  const length = value.trim().length;
  const tone =
    length === 0 ? "text-ink-muted" : length <= ideal ? "text-sage-600" : "text-amber-line";
  return (
    <span className={`spec text-xs ${tone}`}>
      {length} / {ideal}
    </span>
  );
}

export function LandingForm({ values, siteHost }: { values: LandingFormValues; siteHost: string }) {
  const router = useRouter();
  const [form, setForm] = useState(values);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function set<K extends keyof LandingFormValues>(key: K, value: LandingFormValues[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setSaved(false);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await saveLandingPage(form);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSaved(true);
      if (!form.id) router.replace(`/yonetim/sayfalar/${result.id}`);
      else router.refresh();
    });
  }

  function remove() {
    if (!form.id || !confirm("Sayfa kalıcı olarak silinsin mi?")) return;
    startTransition(async () => {
      const result = await deleteLandingPage(form.id!);
      if (result.ok) router.replace("/yonetim/sayfalar");
      else setError(result.error ?? "Silinemedi.");
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-6">
        <section className="panel space-y-4 px-5 py-5">
          <h2 className="text-base font-semibold">Arama sonucu</h2>

          <div>
            <div className="flex items-baseline justify-between">
              <label className="field-label" htmlFor="title">
                Başlık (title)
              </label>
              <Counter value={form.title} ideal={TITLE_IDEAL} />
            </div>
            <input
              id="title"
              className="field"
              value={form.title}
              onChange={(event) => set("title", event.target.value)}
              required
            />
          </div>

          <div>
            <div className="flex items-baseline justify-between">
              <label className="field-label" htmlFor="description">
                Açıklama (meta description)
              </label>
              <Counter value={form.description} ideal={DESCRIPTION_IDEAL} />
            </div>
            <textarea
              id="description"
              className="field min-h-20"
              value={form.description}
              onChange={(event) => set("description", event.target.value)}
              required
            />
          </div>

          <div>
            <label className="field-label" htmlFor="slug">
              Adres
            </label>
            <div className="flex items-center gap-1">
              <span className="text-ink-muted spec shrink-0 text-sm">{siteHost}/</span>
              <input
                id="slug"
                className="field spec"
                value={form.slug}
                onChange={(event) => set("slug", event.target.value.toLowerCase())}
                placeholder="yaka-ipi-fiyatlari"
                required
              />
            </div>
          </div>

          {/* Google sonuç önizlemesi */}
          <div className="border-line-soft bg-paper-raised rounded-[6px] border px-4 py-3">
            <p className="text-ink-muted mb-1 text-xs">Arama sonucunda yaklaşık görünüm</p>
            <p className="truncate text-xs text-[#4d5156]">
              {siteHost} › {form.slug || "…"}
            </p>
            <p className="truncate text-lg leading-snug text-[#1a0dab]">
              {form.title.length > TITLE_IDEAL
                ? `${form.title.slice(0, TITLE_IDEAL)}…`
                : form.title || "Başlık"}
            </p>
            <p className="line-clamp-2 text-sm text-[#4d5156]">
              {form.description.length > DESCRIPTION_IDEAL
                ? `${form.description.slice(0, DESCRIPTION_IDEAL)}…`
                : form.description || "Açıklama"}
            </p>
          </div>
        </section>

        <section className="panel space-y-4 px-5 py-5">
          <h2 className="text-base font-semibold">Sayfa içeriği</h2>

          <div>
            <label className="field-label" htmlFor="heading">
              Sayfa başlığı (H1)
            </label>
            <input
              id="heading"
              className="field"
              value={form.heading}
              onChange={(event) => set("heading", event.target.value)}
              required
            />
          </div>

          <div>
            <label className="field-label" htmlFor="intro">
              Giriş paragrafı
            </label>
            <textarea
              id="intro"
              className="field min-h-24"
              value={form.intro}
              onChange={(event) => set("intro", event.target.value)}
              required
            />
          </div>

          <div>
            <label className="field-label" htmlFor="body">
              Metin
            </label>
            <textarea
              id="body"
              className="field spec min-h-80 text-sm"
              value={form.body}
              onChange={(event) => set("body", event.target.value)}
            />
            <p className="text-ink-muted mt-1 text-xs">
              Boş satır yeni paragraf · <span className="spec">## Başlık</span> ara başlık ·{" "}
              <span className="spec">- madde</span> liste. Fiyat, adet ve süre yazmayın; sayfada
              canlı veriden gösteriliyor.
            </p>
          </div>

          <div>
            <label className="field-label" htmlFor="faqs">
              Sık sorulan sorular
            </label>
            <textarea
              id="faqs"
              className="field spec min-h-40 text-sm"
              value={form.faqsText}
              onChange={(event) => set("faqsText", event.target.value)}
              placeholder={"S: Soru?\nC: Cevap.\n\nS: İkinci soru?\nC: Cevap."}
            />
            <p className="text-ink-muted mt-1 text-xs">
              Her soru <span className="spec">S:</span>, cevabı <span className="spec">C:</span> ile
              başlar. Arama sonuçlarında soru-cevap olarak da görünebilir.
            </p>
          </div>
        </section>
      </div>

      <aside className="space-y-4">
        <section className="panel space-y-4 px-4 py-4">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="accent-flame-500 size-4"
              checked={form.isActive}
              onChange={(event) => set("isActive", event.target.checked)}
            />
            Yayında
          </label>

          <div>
            <label className="field-label" htmlFor="productKind">
              Gösterilecek ürünler
            </label>
            <select
              id="productKind"
              className="field"
              value={form.productKind}
              onChange={(event) =>
                set("productKind", event.target.value as LandingFormValues["productKind"])
              }
            >
              <option value="">Tüm ürünler</option>
              <option value="LANYARD">Yaka ipleri</option>
              <option value="CARD">Kartlar</option>
            </select>
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="accent-flame-500 size-4"
              checked={form.showPriceTable}
              onChange={(event) => set("showPriceTable", event.target.checked)}
            />
            Kademeli fiyat tablosunu göster
          </label>

          <div>
            <label className="field-label" htmlFor="sortOrder">
              Sıra (footer ve ilgili sayfalar)
            </label>
            <input
              id="sortOrder"
              type="number"
              min={0}
              className="field spec"
              value={form.sortOrder}
              onChange={(event) => set("sortOrder", Number(event.target.value))}
            />
          </div>

          {error && <p className="text-flame-600 text-sm">{error}</p>}
          {saved && <p className="text-sage-600 text-sm">Kaydedildi.</p>}

          <button type="submit" className="btn btn-primary w-full" disabled={pending}>
            {pending ? "Kaydediliyor…" : "Kaydet"}
          </button>

          {form.id && values.isActive && (
            <Link href={`/${values.slug}`} target="_blank" className="btn btn-ghost w-full text-sm">
              Sitede aç
            </Link>
          )}
          {form.id && (
            <button
              type="button"
              className="text-flame-600 w-full text-sm hover:underline"
              onClick={remove}
              disabled={pending}
            >
              Sayfayı sil
            </button>
          )}
        </section>
      </aside>
    </form>
  );
}
