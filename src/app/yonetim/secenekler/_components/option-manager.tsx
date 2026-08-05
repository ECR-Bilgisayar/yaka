"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { formatLira } from "@/lib/money";
import {
  saveOption,
  deleteOption,
  saveOptionValue,
  deleteOptionValue,
} from "../actions";

export type OptionValueRow = {
  id: string;
  code: string;
  label: string;
  unitPriceDelta: number;
  setupFee: number;
  isDefault: boolean;
  isActive: boolean;
  sortOrder: number;
};

export type OptionGroup = {
  id: string;
  code: string;
  label: string;
  inputType: string;
  helpText: string | null;
  sortOrder: number;
  usedBy: string[];
  values: OptionValueRow[];
};

const INPUT_TYPE_LABEL: Record<string, string> = {
  SELECT: "Tek seçim",
  MULTI: "Çoklu seçim",
  BOOLEAN: "Evet / hayır",
};

const emptyGroup = {
  code: "",
  label: "",
  inputType: "SELECT",
  helpText: "",
  sortOrder: 0,
};

const emptyValue = {
  code: "",
  label: "",
  unitPriceDelta: "",
  setupFee: "",
  isDefault: false,
  isActive: true,
  sortOrder: 0,
};

function parseAmount(input: string) {
  if (!input.trim()) return 0;
  const value = Number(input.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(value) ? value : 0;
}

export function OptionManager({ groups }: { groups: OptionGroup[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [openGroupId, setOpenGroupId] = useState<string | null>(null);
  const [editingGroup, setEditingGroup] = useState<(typeof emptyGroup & { id?: string }) | null>(
    null,
  );
  const [editingValue, setEditingValue] = useState<
    (typeof emptyValue & { id?: string; optionId: string }) | null
  >(null);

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
    <div className="space-y-4">
      {error && (
        <p className="border-flame-100 bg-flame-50 text-flame-700 rounded-[6px] border px-3 py-2 text-sm">
          {error}
        </p>
      )}

      {groups.map((group) => {
        const isOpen = openGroupId === group.id;
        return (
          <section key={group.id} className="panel overflow-hidden">
            <div className="flex flex-wrap items-center gap-3 px-4 py-3">
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                onClick={() => setOpenGroupId(isOpen ? null : group.id)}
                aria-expanded={isOpen}
              >
                <span className="flex items-center gap-2">
                  <span className="text-ink-muted text-xs">{isOpen ? "▾" : "▸"}</span>
                  <span className="font-semibold">{group.label}</span>
                  <span className="badge spec">{group.code}</span>
                  <span className="badge">{INPUT_TYPE_LABEL[group.inputType]}</span>
                  <span className="badge spec">{group.values.length} değer</span>
                </span>
                {group.usedBy.length > 0 && (
                  <span className="text-ink-muted mt-1 block text-xs">
                    Kullanan ürünler: {group.usedBy.join(", ")}
                  </span>
                )}
              </button>

              <button
                type="button"
                className="btn btn-ghost px-3 py-1.5 text-sm"
                onClick={() =>
                  setEditingGroup({
                    id: group.id,
                    code: group.code,
                    label: group.label,
                    inputType: group.inputType,
                    helpText: group.helpText ?? "",
                    sortOrder: group.sortOrder,
                  })
                }
              >
                Düzenle
              </button>
              <button
                type="button"
                className="btn btn-ghost text-flame-600 px-3 py-1.5 text-sm"
                disabled={pending}
                onClick={() => {
                  if (!confirm(`"${group.label}" grubu silinsin mi?`)) return;
                  run(() => deleteOption(group.id));
                }}
              >
                Sil
              </button>
            </div>

            {isOpen && (
              <div className="border-line border-t">
                {group.helpText && (
                  <p className="text-ink-muted border-line-soft border-b px-4 py-2 text-sm">
                    {group.helpText}
                  </p>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-sm">
                    <thead className="text-ink-muted border-line-soft border-b text-left text-xs uppercase">
                      <tr>
                        <th className="px-4 py-2 font-medium">Değer</th>
                        <th className="px-4 py-2 font-medium">Kod</th>
                        <th className="px-4 py-2 text-right font-medium">Adet farkı</th>
                        <th className="px-4 py-2 text-right font-medium">Kalıp</th>
                        <th className="px-4 py-2 font-medium">Durum</th>
                        <th className="px-4 py-2" />
                      </tr>
                    </thead>
                    <tbody>
                      {group.values.map((value) => (
                        <tr key={value.id} className="border-line-soft border-b last:border-0">
                          <td className="px-4 py-2 font-medium">{value.label}</td>
                          <td className="text-ink-muted spec px-4 py-2 text-xs">{value.code}</td>
                          <td className="spec px-4 py-2 text-right">
                            {value.unitPriceDelta ? formatLira(value.unitPriceDelta) : "—"}
                          </td>
                          <td className="spec px-4 py-2 text-right">
                            {value.setupFee ? formatLira(value.setupFee) : "—"}
                          </td>
                          <td className="px-4 py-2">
                            {value.isDefault && <span className="badge">varsayılan</span>}
                            {!value.isActive && <span className="badge ml-1">pasif</span>}
                          </td>
                          <td className="px-4 py-2 text-right whitespace-nowrap">
                            <button
                              type="button"
                              className="text-ink-soft text-sm hover:underline"
                              onClick={() =>
                                setEditingValue({
                                  id: value.id,
                                  optionId: group.id,
                                  code: value.code,
                                  label: value.label,
                                  unitPriceDelta: value.unitPriceDelta
                                    ? String(value.unitPriceDelta)
                                    : "",
                                  setupFee: value.setupFee ? String(value.setupFee) : "",
                                  isDefault: value.isDefault,
                                  isActive: value.isActive,
                                  sortOrder: value.sortOrder,
                                })
                              }
                            >
                              Düzenle
                            </button>
                            <button
                              type="button"
                              className="text-flame-600 ml-3 text-sm hover:underline"
                              disabled={pending}
                              onClick={() => {
                                if (!confirm(`"${value.label}" silinsin mi?`)) return;
                                run(() => deleteOptionValue(value.id));
                              }}
                            >
                              Sil
                            </button>
                          </td>
                        </tr>
                      ))}
                      {group.values.length === 0 && (
                        <tr>
                          <td colSpan={6} className="text-ink-muted px-4 py-6 text-center">
                            Bu grupta henüz değer yok.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="border-line-soft border-t px-4 py-3">
                  <button
                    type="button"
                    className="btn btn-ghost px-3 py-1.5 text-sm"
                    onClick={() =>
                      setEditingValue({
                        ...emptyValue,
                        optionId: group.id,
                        sortOrder: group.values.length + 1,
                      })
                    }
                  >
                    + Değer ekle
                  </button>
                </div>
              </div>
            )}
          </section>
        );
      })}

      <button
        type="button"
        className="btn btn-ink"
        onClick={() => setEditingGroup({ ...emptyGroup, sortOrder: (groups.length + 1) * 10 })}
      >
        + Seçenek grubu ekle
      </button>

      {editingGroup && (
        <Dialog title={editingGroup.id ? "Grubu düzenle" : "Yeni seçenek grubu"} onClose={() => setEditingGroup(null)}>
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="field-label">Görünen ad</label>
                <input
                  className="field"
                  value={editingGroup.label}
                  onChange={(e) => setEditingGroup({ ...editingGroup, label: e.target.value })}
                  placeholder="İp Genişliği"
                />
              </div>
              <div>
                <label className="field-label">Kod</label>
                <input
                  className="field spec"
                  value={editingGroup.code}
                  onChange={(e) => setEditingGroup({ ...editingGroup, code: e.target.value })}
                  placeholder="width"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="field-label">Seçim tipi</label>
                <select
                  className="field"
                  value={editingGroup.inputType}
                  onChange={(e) => setEditingGroup({ ...editingGroup, inputType: e.target.value })}
                >
                  <option value="SELECT">Tek seçim</option>
                  <option value="MULTI">Çoklu seçim</option>
                  <option value="BOOLEAN">Evet / hayır</option>
                </select>
              </div>
              <div>
                <label className="field-label">Sıra</label>
                <input
                  type="number"
                  className="field spec"
                  value={editingGroup.sortOrder}
                  onChange={(e) =>
                    setEditingGroup({ ...editingGroup, sortOrder: Number(e.target.value) })
                  }
                />
              </div>
            </div>

            <div>
              <label className="field-label">Açıklama (müşteriye gösterilir)</label>
              <textarea
                rows={2}
                className="field resize-y"
                value={editingGroup.helpText}
                onChange={(e) => setEditingGroup({ ...editingGroup, helpText: e.target.value })}
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" className="btn btn-ghost" onClick={() => setEditingGroup(null)}>
                Vazgeç
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={pending}
                onClick={() =>
                  run(
                    () =>
                      saveOption({
                        ...editingGroup,
                        helpText: editingGroup.helpText,
                      }),
                    () => setEditingGroup(null),
                  )
                }
              >
                {pending ? "Kaydediliyor…" : "Kaydet"}
              </button>
            </div>
          </div>
        </Dialog>
      )}

      {editingValue && (
        <Dialog title={editingValue.id ? "Değeri düzenle" : "Yeni değer"} onClose={() => setEditingValue(null)}>
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="field-label">Görünen ad</label>
                <input
                  className="field"
                  value={editingValue.label}
                  onChange={(e) => setEditingValue({ ...editingValue, label: e.target.value })}
                  placeholder="20 mm"
                />
              </div>
              <div>
                <label className="field-label">Kod</label>
                <input
                  className="field spec"
                  value={editingValue.code}
                  onChange={(e) => setEditingValue({ ...editingValue, code: e.target.value })}
                  placeholder="20mm"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="field-label">Adet başına fark (₺)</label>
                <input
                  className="field spec"
                  inputMode="decimal"
                  value={editingValue.unitPriceDelta}
                  onChange={(e) =>
                    setEditingValue({ ...editingValue, unitPriceDelta: e.target.value })
                  }
                  placeholder="0,00"
                />
              </div>
              <div>
                <label className="field-label">Kalıp / kurulum (₺)</label>
                <input
                  className="field spec"
                  inputMode="decimal"
                  value={editingValue.setupFee}
                  onChange={(e) => setEditingValue({ ...editingValue, setupFee: e.target.value })}
                  placeholder="0,00"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <label className="text-ink-soft flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="accent-flame-500 size-4"
                  checked={editingValue.isDefault}
                  onChange={(e) =>
                    setEditingValue({ ...editingValue, isDefault: e.target.checked })
                  }
                />
                Varsayılan seçim
              </label>
              <label className="text-ink-soft flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="accent-flame-500 size-4"
                  checked={editingValue.isActive}
                  onChange={(e) => setEditingValue({ ...editingValue, isActive: e.target.checked })}
                />
                Satışta
              </label>
              <label className="text-ink-soft flex items-center gap-2 text-sm">
                Sıra
                <input
                  type="number"
                  className="field spec w-20 px-2 py-1"
                  value={editingValue.sortOrder}
                  onChange={(e) =>
                    setEditingValue({ ...editingValue, sortOrder: Number(e.target.value) })
                  }
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" className="btn btn-ghost" onClick={() => setEditingValue(null)}>
                Vazgeç
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={pending}
                onClick={() =>
                  run(
                    () =>
                      saveOptionValue({
                        ...editingValue,
                        unitPriceDelta: parseAmount(editingValue.unitPriceDelta),
                        setupFee: parseAmount(editingValue.setupFee),
                      }),
                    () => setEditingValue(null),
                  )
                }
              >
                {pending ? "Kaydediliyor…" : "Kaydet"}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="panel max-h-[90vh] w-full max-w-lg overflow-y-auto px-5 py-5">
        <h2 className="mb-4 text-lg font-semibold">{title}</h2>
        {children}
      </div>
    </div>
  );
}
