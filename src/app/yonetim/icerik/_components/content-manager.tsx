"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { Dialog } from "@/components/dialog";
import { FileUpload } from "@/components/file-upload";
import { PAGE_BLOCKS, PAGE_VARIABLES } from "@/lib/page-blocks";
import {
  saveFaq,
  deleteFaq,
  saveSitePage,
  deleteSitePage,
  saveDownloadableFile,
  deleteDownloadableFile,
} from "../actions";

export type FaqRow = {
  id: string;
  question: string;
  answer: string;
  category: string | null;
  isActive: boolean;
  sortOrder: number;
};

export type PageGroup = "CORPORATE" | "HELP" | "LEGAL";

export type PageRow = {
  id: string;
  slug: string;
  title: string;
  content: string;
  isActive: boolean;
  description: string | null;
  group: PageGroup;
  sortOrder: number;
  showInMenu: boolean;
};

const GROUP_LABEL: Record<PageGroup, string> = {
  CORPORATE: "Kurumsal",
  HELP: "Yardım",
  LEGAL: "Yasal",
};

export type FileRow = {
  id: string;
  kind: string;
  title: string;
  description: string | null;
  fileUrl: string;
  fileFormat: string;
  sizeLabel: string | null;
  previewUrl: string | null;
  isActive: boolean;
  sortOrder: number;
};

type Tab = "sss" | "sayfalar" | "dosyalar";

const TABS: Array<{ id: Tab; label: string }> = [
  { id: "sss", label: "Sık Sorulan Sorular" },
  { id: "sayfalar", label: "Sayfalar" },
  { id: "dosyalar", label: "Şablon & Örnek Dosyalar" },
];

export function ContentManager({
  faqs,
  pages,
  files,
}: {
  faqs: FaqRow[];
  pages: PageRow[];
  files: FileRow[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("sss");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [editingFaq, setEditingFaq] = useState<Partial<FaqRow> | null>(null);
  const [editingPage, setEditingPage] = useState<Partial<PageRow> | null>(null);
  const [editingFile, setEditingFile] = useState<Partial<FileRow> | null>(null);

  function run(action: () => Promise<{ ok: boolean; error?: string }>, onDone?: () => void) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        onDone?.();
        router.refresh();
      } else {
        setError(result.error ?? "İşlem tamamlanamadı.");
      }
    });
  }

  return (
    <div className="space-y-5">
      <div className="border-line flex flex-wrap gap-1 border-b">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm transition-colors ${
              tab === item.id
                ? "border-flame-500 text-ink font-medium"
                : "text-ink-muted hover:text-ink border-transparent"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && (
        <p className="border-flame-100 bg-flame-50 text-flame-700 rounded-[6px] border px-3 py-2 text-sm">
          {error}
        </p>
      )}

      {tab === "sss" && (
        <section className="space-y-3">
          {faqs.map((faq) => (
            <article key={faq.id} className="panel px-4 py-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-medium">{faq.question}</h3>
                  <p className="text-ink-soft mt-1 line-clamp-2 text-sm">{faq.answer}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {faq.category && <span className="badge">{faq.category}</span>}
                  {!faq.isActive && <span className="badge">gizli</span>}
                </div>
              </div>
              <div className="mt-3 flex justify-end gap-3 text-sm">
                <button
                  type="button"
                  className="text-ink-soft hover:underline"
                  onClick={() => setEditingFaq(faq)}
                >
                  Düzenle
                </button>
                <button
                  type="button"
                  className="text-flame-600 hover:underline"
                  disabled={pending}
                  onClick={() => {
                    if (!confirm("Bu soru silinsin mi?")) return;
                    run(() => deleteFaq(faq.id));
                  }}
                >
                  Sil
                </button>
              </div>
            </article>
          ))}

          {faqs.length === 0 && (
            <div className="panel px-4 py-10 text-center">
              <p className="text-ink-muted text-sm">Henüz soru eklenmedi.</p>
            </div>
          )}

          <button
            type="button"
            className="btn btn-ink"
            onClick={() => setEditingFaq({ isActive: true, sortOrder: (faqs.length + 1) * 10 })}
          >
            + Soru ekle
          </button>
        </section>
      )}

      {tab === "sayfalar" && (
        <section className="space-y-3">
          {pages.map((page) => (
            <article key={page.id} className="panel px-4 py-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-medium">{page.title}</h3>
                  <p className="text-ink-muted spec text-xs">/{page.slug}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="badge">{GROUP_LABEL[page.group]}</span>
                  {page.showInMenu && <span className="badge">menüde</span>}
                  {page.content.trim().length === 0 ? (
                    <span className="badge">içerik yok</span>
                  ) : (
                    <span className="badge spec">
                      {page.content.trim().length.toLocaleString("tr-TR")} karakter
                    </span>
                  )}
                  <span className="badge">{page.isActive ? "yayında" : "taslak"}</span>
                </div>
              </div>
              <div className="mt-3 flex justify-end gap-3 text-sm">
                <button
                  type="button"
                  className="text-ink-soft hover:underline"
                  onClick={() => setEditingPage(page)}
                >
                  Düzenle
                </button>
                <button
                  type="button"
                  className="text-flame-600 hover:underline"
                  disabled={pending}
                  onClick={() => {
                    if (!confirm(`"${page.title}" silinsin mi?`)) return;
                    run(() => deleteSitePage(page.id));
                  }}
                >
                  Sil
                </button>
              </div>
            </article>
          ))}

          <button
            type="button"
            className="btn btn-ink"
            onClick={() =>
              setEditingPage({
                isActive: false,
                content: "",
                group: "HELP",
                sortOrder: (pages.length + 1) * 10,
                showInMenu: false,
              })
            }
          >
            + Sayfa ekle
          </button>
        </section>
      )}

      {tab === "dosyalar" && (
        <section className="space-y-3">
          {files.map((file) => (
            <article key={file.id} className="panel flex flex-wrap items-center gap-3 px-4 py-3.5">
              <div className="min-w-0 flex-1">
                <h3 className="font-medium">{file.title}</h3>
                {file.description && (
                  <p className="text-ink-soft mt-0.5 text-sm">{file.description}</p>
                )}
                <p className="text-ink-muted spec mt-1 text-xs">
                  {file.fileFormat}
                  {file.sizeLabel && ` · ${file.sizeLabel}`}
                </p>
              </div>
              <span className="badge">{file.kind === "TEMPLATE" ? "şablon" : "örnek"}</span>
              {!file.isActive && <span className="badge">gizli</span>}
              <div className="flex gap-3 text-sm">
                <a
                  href={file.fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-ink-soft hover:underline"
                >
                  Aç
                </a>
                <button
                  type="button"
                  className="text-ink-soft hover:underline"
                  onClick={() => setEditingFile(file)}
                >
                  Düzenle
                </button>
                <button
                  type="button"
                  className="text-flame-600 hover:underline"
                  disabled={pending}
                  onClick={() => {
                    if (!confirm(`"${file.title}" silinsin mi?`)) return;
                    run(() => deleteDownloadableFile(file.id));
                  }}
                >
                  Sil
                </button>
              </div>
            </article>
          ))}

          {files.length === 0 && (
            <div className="panel px-4 py-10 text-center">
              <p className="text-ink-muted text-sm">
                Henüz şablon yok. Müşteri tasarımını doğru ölçüde hazırlayabilsin diye en az bir
                şablon yayınlanmalı.
              </p>
            </div>
          )}

          <button
            type="button"
            className="btn btn-ink"
            onClick={() =>
              setEditingFile({
                kind: "TEMPLATE",
                isActive: true,
                sortOrder: (files.length + 1) * 10,
              })
            }
          >
            + Dosya ekle
          </button>
        </section>
      )}

      {editingFaq && (
        <Dialog
          title={editingFaq.id ? "Soruyu düzenle" : "Yeni soru"}
          onClose={() => setEditingFaq(null)}
        >
          <div className="space-y-3">
            <div>
              <label className="field-label">Soru</label>
              <input
                className="field"
                value={editingFaq.question ?? ""}
                onChange={(e) => setEditingFaq({ ...editingFaq, question: e.target.value })}
                placeholder="Minimum sipariş adedi nedir?"
              />
            </div>
            <div>
              <label className="field-label">Cevap</label>
              <textarea
                rows={5}
                className="field resize-y"
                value={editingFaq.answer ?? ""}
                onChange={(e) => setEditingFaq({ ...editingFaq, answer: e.target.value })}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="field-label">Kategori</label>
                <input
                  className="field"
                  value={editingFaq.category ?? ""}
                  onChange={(e) => setEditingFaq({ ...editingFaq, category: e.target.value })}
                  placeholder="Sipariş"
                />
              </div>
              <div>
                <label className="field-label">Sıra</label>
                <input
                  type="number"
                  className="field spec"
                  value={editingFaq.sortOrder ?? 0}
                  onChange={(e) =>
                    setEditingFaq({ ...editingFaq, sortOrder: Number(e.target.value) })
                  }
                />
              </div>
            </div>
            <label className="text-ink-soft flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="accent-flame-500 size-4"
                checked={editingFaq.isActive ?? true}
                onChange={(e) => setEditingFaq({ ...editingFaq, isActive: e.target.checked })}
              />
              Sitede göster
            </label>

            <FormButtons
              pending={pending}
              onCancel={() => setEditingFaq(null)}
              onSave={() =>
                run(
                  () => saveFaq(editingFaq),
                  () => setEditingFaq(null),
                )
              }
            />
          </div>
        </Dialog>
      )}

      {editingPage && (
        <Dialog
          wide
          title={editingPage.id ? (editingPage.title ?? "Sayfa") : "Yeni sayfa"}
          onClose={() => setEditingPage(null)}
        >
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="field-label">Başlık</label>
                <input
                  className="field"
                  value={editingPage.title ?? ""}
                  onChange={(e) => setEditingPage({ ...editingPage, title: e.target.value })}
                />
              </div>
              <div>
                <label className="field-label">Adres</label>
                <input
                  className="field spec"
                  value={editingPage.slug ?? ""}
                  onChange={(e) => setEditingPage({ ...editingPage, slug: e.target.value })}
                  placeholder="mesafeli-satis-sozlesmesi"
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="field-label">Alt bilgideki grup</label>
                <select
                  className="field"
                  value={editingPage.group ?? "HELP"}
                  onChange={(e) =>
                    setEditingPage({ ...editingPage, group: e.target.value as PageGroup })
                  }
                >
                  {Object.entries(GROUP_LABEL).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label">Sıra</label>
                <input
                  type="number"
                  className="field spec"
                  value={editingPage.sortOrder ?? 0}
                  onChange={(e) =>
                    setEditingPage({ ...editingPage, sortOrder: Number(e.target.value) || 0 })
                  }
                />
              </div>
              <label className="text-ink-soft flex items-center gap-2 self-end pb-3 text-sm">
                <input
                  type="checkbox"
                  className="accent-flame-500 size-4"
                  checked={editingPage.showInMenu ?? false}
                  onChange={(e) => setEditingPage({ ...editingPage, showInMenu: e.target.checked })}
                />
                Üst menüde göster
              </label>
            </div>
            <div>
              <label className="field-label">Kısa açıklama (arama sonucu ve başlık altı)</label>
              <textarea
                rows={2}
                className="field resize-y text-sm"
                maxLength={300}
                value={editingPage.description ?? ""}
                onChange={(e) => setEditingPage({ ...editingPage, description: e.target.value })}
              />
            </div>
            <div>
              <div className="flex flex-wrap items-end justify-between gap-2">
                <label className="field-label">İçerik</label>
                <FileUpload
                  kind="OTHER"
                  accept=".png,.jpg,.jpeg,.webp"
                  label="Görsel ekle"
                  onUploaded={(file) =>
                    setEditingPage((current) =>
                      current
                        ? {
                            ...current,
                            content: `${(current.content ?? "").trimEnd()}\n\n![${file.originalName.replace(/\.[^.]+$/, "")}](${file.url})\n`,
                          }
                        : current,
                    )
                  }
                />
              </div>
              <textarea
                rows={16}
                className="field mt-1 resize-y font-mono text-sm"
                value={editingPage.content ?? ""}
                onChange={(e) => setEditingPage({ ...editingPage, content: e.target.value })}
                placeholder="Metni buraya yapıştırın. Boş satır yeni paragraf yapar."
              />
              <details className="text-ink-muted mt-2 text-xs">
                <summary className="cursor-pointer">Yazım kılavuzu</summary>
                <div className="mt-2 space-y-2 leading-relaxed">
                  <p>
                    Boş satır: yeni paragraf · <code>## Başlık</code> · <code>- madde</code> ·{" "}
                    <code>**kalın**</code> · <code>[metin](/adres)</code> bağlantı ·{" "}
                    <code>![açıklama](görsel adresi)</code> görsel (“Görsel ekle” kendisi yazar)
                  </p>
                  <p>
                    Canlı bölümler — tek satıra yazılır, bilgiler panelden gelir:{" "}
                    {Object.entries(PAGE_BLOCKS).map(([name, label], index) => (
                      <span key={name}>
                        {index > 0 && " · "}
                        <code>[[{name}]]</code> {label}
                      </span>
                    ))}
                  </p>
                  <p>
                    Cümle içinde ayardan gelen değer:{" "}
                    {Object.entries(PAGE_VARIABLES).map(([name, label], index) => (
                      <span key={name}>
                        {index > 0 && " · "}
                        <code>{`{{${name}}}`}</code> {label}
                      </span>
                    ))}
                  </p>
                </div>
              </details>
            </div>
            <label className="text-ink-soft flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="accent-flame-500 size-4"
                checked={editingPage.isActive ?? false}
                onChange={(e) => setEditingPage({ ...editingPage, isActive: e.target.checked })}
              />
              Yayında (boş içerikli sayfa yayınlanamaz)
            </label>

            <FormButtons
              pending={pending}
              onCancel={() => setEditingPage(null)}
              onSave={() =>
                run(
                  () => saveSitePage(editingPage),
                  () => setEditingPage(null),
                )
              }
            />
          </div>
        </Dialog>
      )}

      {editingFile && (
        <Dialog
          title={editingFile.id ? "Dosyayı düzenle" : "Yeni dosya"}
          onClose={() => setEditingFile(null)}
        >
          <div className="space-y-3">
            <div>
              <label className="field-label">Başlık</label>
              <input
                className="field"
                value={editingFile.title ?? ""}
                onChange={(e) => setEditingFile({ ...editingFile, title: e.target.value })}
                placeholder="Tek kanca yaka ipi şablonu"
              />
            </div>
            <div>
              <label className="field-label">Açıklama</label>
              <input
                className="field"
                value={editingFile.description ?? ""}
                onChange={(e) => setEditingFile({ ...editingFile, description: e.target.value })}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="field-label">Tür</label>
                <select
                  className="field"
                  value={editingFile.kind ?? "TEMPLATE"}
                  onChange={(e) => setEditingFile({ ...editingFile, kind: e.target.value })}
                >
                  <option value="TEMPLATE">Şablon</option>
                  <option value="SAMPLE">Örnek tasarım</option>
                </select>
              </div>
              <div>
                <label className="field-label">Biçim</label>
                <input
                  className="field spec"
                  value={editingFile.fileFormat ?? ""}
                  onChange={(e) => setEditingFile({ ...editingFile, fileFormat: e.target.value })}
                  placeholder="PDF"
                />
              </div>
              <div>
                <label className="field-label">Ölçü etiketi</label>
                <input
                  className="field spec"
                  value={editingFile.sizeLabel ?? ""}
                  onChange={(e) => setEditingFile({ ...editingFile, sizeLabel: e.target.value })}
                  placeholder="90 cm × 20 mm"
                />
              </div>
            </div>

            <div className="border-line-soft bg-paper rounded-[6px] border px-3 py-3">
              {editingFile.fileUrl ? (
                <p className="text-sm">
                  <span className="text-sage-600">Dosya hazır.</span>{" "}
                  <a
                    href={editingFile.fileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-flame-600 underline"
                  >
                    Önizle
                  </a>
                </p>
              ) : (
                <p className="text-ink-muted text-sm">Henüz dosya yüklenmedi.</p>
              )}
              <FileUpload
                className="mt-2"
                kind={(editingFile.kind as "TEMPLATE" | "SAMPLE") ?? "TEMPLATE"}
                label={editingFile.fileUrl ? "Dosyayı değiştir" : "Dosya yükle"}
                onUploaded={(uploaded) =>
                  setEditingFile((prev) => ({
                    ...prev,
                    fileUrl: uploaded.url,
                    fileFormat:
                      prev?.fileFormat ||
                      (uploaded.originalName.split(".").pop()?.toUpperCase() ?? ""),
                  }))
                }
              />
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <label className="text-ink-soft flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="accent-flame-500 size-4"
                  checked={editingFile.isActive ?? true}
                  onChange={(e) => setEditingFile({ ...editingFile, isActive: e.target.checked })}
                />
                Sitede göster
              </label>
              <label className="text-ink-soft flex items-center gap-2 text-sm">
                Sıra
                <input
                  type="number"
                  className="field spec w-20 px-2 py-1"
                  value={editingFile.sortOrder ?? 0}
                  onChange={(e) =>
                    setEditingFile({ ...editingFile, sortOrder: Number(e.target.value) })
                  }
                />
              </label>
            </div>

            <FormButtons
              pending={pending}
              onCancel={() => setEditingFile(null)}
              onSave={() =>
                run(
                  () => saveDownloadableFile(editingFile),
                  () => setEditingFile(null),
                )
              }
            />
          </div>
        </Dialog>
      )}
    </div>
  );
}

function FormButtons({
  pending,
  onCancel,
  onSave,
}: {
  pending: boolean;
  onCancel: () => void;
  onSave: () => void;
}) {
  return (
    <div className="flex justify-end gap-2 pt-1">
      <button type="button" className="btn btn-ghost" onClick={onCancel}>
        Vazgeç
      </button>
      <button type="button" className="btn btn-primary" disabled={pending} onClick={onSave}>
        {pending ? "Kaydediliyor…" : "Kaydet"}
      </button>
    </div>
  );
}
