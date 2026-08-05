"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { Dialog } from "@/components/dialog";
import { formatLira } from "@/lib/money";
import {
  saveBankAccount,
  deleteBankAccount,
  saveShippingRate,
  deleteShippingRate,
} from "../actions";

export type BankAccountRow = {
  id: string;
  bankName: string;
  branch: string | null;
  accountHolder: string;
  iban: string;
  currency: string;
  isActive: boolean;
  sortOrder: number;
};

export type ShippingRateRow = {
  id: string;
  label: string;
  minSubtotal: number;
  maxSubtotal: number | null;
  fee: number;
  isActive: boolean;
  sortOrder: number;
};

/** IBAN'ı dörtlü gruplar halinde okunur hale getirir */
function formatIban(iban: string) {
  return iban.replace(/(.{4})/g, "$1 ").trim();
}

export function CommerceManager({
  accounts,
  rates,
}: {
  accounts: BankAccountRow[];
  rates: ShippingRateRow[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [editingAccount, setEditingAccount] = useState<Partial<BankAccountRow> | null>(null);
  const [editingRate, setEditingRate] = useState<Partial<ShippingRateRow> | null>(null);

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
    <div className="space-y-6">
      {error && (
        <p className="border-flame-100 bg-flame-50 text-flame-700 rounded-[6px] border px-3 py-2 text-sm">
          {error}
        </p>
      )}

      <section className="panel overflow-hidden">
        <div className="border-line border-b px-4 py-3">
          <h2 className="text-base font-semibold">Havale hesapları</h2>
          <p className="text-ink-muted mt-1 text-sm">
            Havale ile ödemeyi seçen müşteriye bu hesaplar gösterilir. Hiç aktif hesap yoksa
            havale seçeneği ödeme adımında çıkmaz.
          </p>
        </div>

        <div className="divide-line-soft divide-y">
          {accounts.map((account) => (
            <div key={account.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {account.bankName}
                  {account.branch && (
                    <span className="text-ink-muted font-normal"> · {account.branch}</span>
                  )}
                </p>
                <p className="text-ink-soft spec text-sm">{formatIban(account.iban)}</p>
                <p className="text-ink-muted text-xs">{account.accountHolder}</p>
              </div>
              <span className="badge spec">{account.currency}</span>
              {!account.isActive && <span className="badge">pasif</span>}
              <div className="flex gap-3 text-sm">
                <button
                  type="button"
                  className="text-ink-soft hover:underline"
                  onClick={() => setEditingAccount(account)}
                >
                  Düzenle
                </button>
                <button
                  type="button"
                  className="text-flame-600 hover:underline"
                  disabled={pending}
                  onClick={() => {
                    if (!confirm(`${account.bankName} hesabı silinsin mi?`)) return;
                    run(() => deleteBankAccount(account.id));
                  }}
                >
                  Sil
                </button>
              </div>
            </div>
          ))}

          {accounts.length === 0 && (
            <p className="text-ink-muted px-4 py-8 text-center text-sm">
              Henüz hesap eklenmedi.
            </p>
          )}
        </div>

        <div className="border-line border-t px-4 py-3">
          <button
            type="button"
            className="btn btn-ghost px-3 py-1.5 text-sm"
            onClick={() =>
              setEditingAccount({
                currency: "TRY",
                isActive: true,
                sortOrder: (accounts.length + 1) * 10,
              })
            }
          >
            + Hesap ekle
          </button>
        </div>
      </section>

      <section className="panel overflow-hidden">
        <div className="border-line border-b px-4 py-3">
          <h2 className="text-base font-semibold">Kargo ücretleri</h2>
          <p className="text-ink-muted mt-1 text-sm">
            Sipariş ara toplamına göre kademeli. Ücretsiz kargo için ücreti 0 girin. Hiç kural
            yoksa kargo ücretsiz kabul edilir.
          </p>
        </div>

        <div className="divide-line-soft divide-y">
          {rates.map((rate) => (
            <div key={rate.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{rate.label}</p>
                <p className="text-ink-muted spec text-sm">
                  {formatLira(rate.minSubtotal)}
                  {rate.maxSubtotal === null ? " ve üzeri" : ` – ${formatLira(rate.maxSubtotal)}`}
                </p>
              </div>
              <span className="spec font-medium">
                {rate.fee === 0 ? "Ücretsiz" : formatLira(rate.fee)}
              </span>
              {!rate.isActive && <span className="badge">pasif</span>}
              <div className="flex gap-3 text-sm">
                <button
                  type="button"
                  className="text-ink-soft hover:underline"
                  onClick={() => setEditingRate(rate)}
                >
                  Düzenle
                </button>
                <button
                  type="button"
                  className="text-flame-600 hover:underline"
                  disabled={pending}
                  onClick={() => {
                    if (!confirm(`"${rate.label}" kuralı silinsin mi?`)) return;
                    run(() => deleteShippingRate(rate.id));
                  }}
                >
                  Sil
                </button>
              </div>
            </div>
          ))}

          {rates.length === 0 && (
            <p className="text-ink-muted px-4 py-8 text-center text-sm">
              Kural yok — şu an tüm siparişlerde kargo ücretsiz görünür.
            </p>
          )}
        </div>

        <div className="border-line border-t px-4 py-3">
          <button
            type="button"
            className="btn btn-ghost px-3 py-1.5 text-sm"
            onClick={() =>
              setEditingRate({ isActive: true, sortOrder: (rates.length + 1) * 10, fee: 0 })
            }
          >
            + Kural ekle
          </button>
        </div>
      </section>

      {editingAccount && (
        <Dialog
          title={editingAccount.id ? "Hesabı düzenle" : "Yeni banka hesabı"}
          onClose={() => setEditingAccount(null)}
        >
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="field-label">Banka</label>
                <input
                  className="field"
                  value={editingAccount.bankName ?? ""}
                  onChange={(e) =>
                    setEditingAccount({ ...editingAccount, bankName: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="field-label">Şube (isteğe bağlı)</label>
                <input
                  className="field"
                  value={editingAccount.branch ?? ""}
                  onChange={(e) => setEditingAccount({ ...editingAccount, branch: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="field-label">Hesap sahibi</label>
              <input
                className="field"
                value={editingAccount.accountHolder ?? ""}
                onChange={(e) =>
                  setEditingAccount({ ...editingAccount, accountHolder: e.target.value })
                }
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <div>
                <label className="field-label">IBAN</label>
                <input
                  className="field spec"
                  value={editingAccount.iban ?? ""}
                  onChange={(e) => setEditingAccount({ ...editingAccount, iban: e.target.value })}
                  placeholder="TR00 0000 0000 0000 0000 0000 00"
                />
              </div>
              <div>
                <label className="field-label">Para birimi</label>
                <input
                  className="field spec w-24"
                  value={editingAccount.currency ?? "TRY"}
                  onChange={(e) =>
                    setEditingAccount({ ...editingAccount, currency: e.target.value })
                  }
                />
              </div>
            </div>
            <label className="text-ink-soft flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="accent-flame-500 size-4"
                checked={editingAccount.isActive ?? true}
                onChange={(e) =>
                  setEditingAccount({ ...editingAccount, isActive: e.target.checked })
                }
              />
              Müşteriye göster
            </label>

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" className="btn btn-ghost" onClick={() => setEditingAccount(null)}>
                Vazgeç
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={pending}
                onClick={() =>
                  run(() => saveBankAccount(editingAccount), () => setEditingAccount(null))
                }
              >
                {pending ? "Kaydediliyor…" : "Kaydet"}
              </button>
            </div>
          </div>
        </Dialog>
      )}

      {editingRate && (
        <Dialog
          title={editingRate.id ? "Kuralı düzenle" : "Yeni kargo kuralı"}
          onClose={() => setEditingRate(null)}
        >
          <div className="space-y-3">
            <div>
              <label className="field-label">Kural adı</label>
              <input
                className="field"
                value={editingRate.label ?? ""}
                onChange={(e) => setEditingRate({ ...editingRate, label: e.target.value })}
                placeholder="Standart kargo"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="field-label">Alt sınır (₺)</label>
                <input
                  className="field spec"
                  inputMode="decimal"
                  value={editingRate.minSubtotal ?? 0}
                  onChange={(e) =>
                    setEditingRate({ ...editingRate, minSubtotal: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <label className="field-label">Üst sınır (₺)</label>
                <input
                  className="field spec"
                  inputMode="decimal"
                  value={editingRate.maxSubtotal ?? ""}
                  placeholder="sınırsız"
                  onChange={(e) =>
                    setEditingRate({
                      ...editingRate,
                      maxSubtotal: e.target.value.trim() ? Number(e.target.value) : null,
                    })
                  }
                />
              </div>
              <div>
                <label className="field-label">Kargo ücreti (₺)</label>
                <input
                  className="field spec"
                  inputMode="decimal"
                  value={editingRate.fee ?? 0}
                  onChange={(e) => setEditingRate({ ...editingRate, fee: Number(e.target.value) })}
                />
              </div>
            </div>

            <label className="text-ink-soft flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="accent-flame-500 size-4"
                checked={editingRate.isActive ?? true}
                onChange={(e) => setEditingRate({ ...editingRate, isActive: e.target.checked })}
              />
              Kural aktif
            </label>

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" className="btn btn-ghost" onClick={() => setEditingRate(null)}>
                Vazgeç
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={pending}
                onClick={() =>
                  run(() => saveShippingRate(editingRate), () => setEditingRate(null))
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
