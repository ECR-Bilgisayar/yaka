"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { Dialog } from "@/components/dialog";
import { deleteAddress, saveAddress } from "../actions";

export type AddressRow = {
  id: string;
  kind: string;
  title: string;
  recipient: string;
  phone: string;
  city: string;
  district: string;
  line: string;
  postCode: string | null;
  isDefault: boolean;
};

const KIND_LABEL: Record<string, string> = {
  SHIPPING: "Teslimat",
  BILLING: "Fatura",
};

const emptyDraft: Partial<AddressRow> = {
  kind: "SHIPPING",
  isDefault: false,
};

export function AddressManager({ addresses }: { addresses: AddressRow[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Partial<AddressRow> | null>(null);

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
    <div className="space-y-3">
      {error && (
        <p className="border-flame-100 bg-flame-50 text-flame-700 rounded-[6px] border px-3 py-2 text-sm">
          {error}
        </p>
      )}

      {addresses.map((address) => (
        <article key={address.id} className="panel px-5 py-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-medium">{address.title}</h3>
              <p className="text-ink-soft mt-1 text-sm">
                {address.recipient} · <span className="spec">{address.phone}</span>
              </p>
              <p className="text-ink-muted mt-1 text-sm">
                {address.line}, {address.district}/{address.city}
                {address.postCode && <span className="spec"> {address.postCode}</span>}
              </p>
            </div>
            <div className="flex shrink-0 gap-1.5">
              <span className="badge">{KIND_LABEL[address.kind] ?? address.kind}</span>
              {address.isDefault && <span className="badge">varsayılan</span>}
            </div>
          </div>

          <div className="border-line-soft mt-4 flex justify-end gap-4 border-t pt-3 text-sm">
            <button
              type="button"
              className="text-ink-soft hover:underline"
              onClick={() => setDraft(address)}
            >
              Düzenle
            </button>
            <button
              type="button"
              className="text-flame-600 hover:underline"
              disabled={pending}
              onClick={() => {
                if (!confirm(`"${address.title}" silinsin mi?`)) return;
                run(() => deleteAddress(address.id));
              }}
            >
              Sil
            </button>
          </div>
        </article>
      ))}

      {addresses.length === 0 && (
        <div className="panel px-6 py-14 text-center">
          <p className="text-ink-soft">Kayıtlı adresiniz yok.</p>
          <p className="text-ink-muted mt-1 text-sm">
            Adres eklerseniz sipariş sırasında tek tıkla seçebilirsiniz.
          </p>
        </div>
      )}

      <button type="button" className="btn btn-ink" onClick={() => setDraft(emptyDraft)}>
        + Adres ekle
      </button>

      {draft && (
        <Dialog
          title={draft.id ? "Adresi düzenle" : "Yeni adres"}
          onClose={() => setDraft(null)}
          wide
        >
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="field-label">Tür</label>
                <select
                  className="field"
                  value={draft.kind ?? "SHIPPING"}
                  onChange={(event) => setDraft({ ...draft, kind: event.target.value })}
                >
                  <option value="SHIPPING">Teslimat</option>
                  <option value="BILLING">Fatura</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="field-label">Adres başlığı</label>
                <input
                  className="field"
                  value={draft.title ?? ""}
                  onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                  placeholder="Merkez ofis"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="field-label">Alıcı</label>
                <input
                  className="field"
                  value={draft.recipient ?? ""}
                  onChange={(event) => setDraft({ ...draft, recipient: event.target.value })}
                />
              </div>
              <div>
                <label className="field-label">Telefon</label>
                <input
                  className="field spec"
                  value={draft.phone ?? ""}
                  onChange={(event) => setDraft({ ...draft, phone: event.target.value })}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="field-label">İl</label>
                <input
                  className="field"
                  value={draft.city ?? ""}
                  onChange={(event) => setDraft({ ...draft, city: event.target.value })}
                />
              </div>
              <div>
                <label className="field-label">İlçe</label>
                <input
                  className="field"
                  value={draft.district ?? ""}
                  onChange={(event) => setDraft({ ...draft, district: event.target.value })}
                />
              </div>
              <div>
                <label className="field-label">Posta kodu</label>
                <input
                  className="field spec"
                  value={draft.postCode ?? ""}
                  onChange={(event) => setDraft({ ...draft, postCode: event.target.value })}
                />
              </div>
            </div>

            <div>
              <label className="field-label">Açık adres</label>
              <textarea
                rows={3}
                className="field resize-y"
                value={draft.line ?? ""}
                onChange={(event) => setDraft({ ...draft, line: event.target.value })}
              />
            </div>

            <label className="text-ink-soft flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="accent-flame-500 size-4"
                checked={draft.isDefault ?? false}
                onChange={(event) => setDraft({ ...draft, isDefault: event.target.checked })}
              />
              Bu türde varsayılan adresim olsun
            </label>

            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => setDraft(null)}>
                Vazgeç
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={pending}
                onClick={() =>
                  run(
                    () => saveAddress({ ...draft, postCode: draft.postCode ?? "" }),
                    () => setDraft(null),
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
