"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { Dialog } from "@/components/dialog";
import { updateCustomer } from "../actions";

export type CustomerRow = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  accountType: string;
  role: string;
  isTrusted: boolean;
  discountRate: number | null;
};

export function CustomerEditor({ customer }: { customer: CustomerRow }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(customer);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <>
      <button
        type="button"
        className="text-ink-soft text-sm hover:underline"
        onClick={() => {
          setDraft(customer);
          setError(null);
          setOpen(true);
        }}
      >
        Düzenle
      </button>

      {open && (
        <Dialog title={customer.email} onClose={() => setOpen(false)}>
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="field-label">Ad soyad</label>
                <input
                  className="field"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </div>
              <div>
                <label className="field-label">Telefon</label>
                <input
                  className="field spec"
                  value={draft.phone ?? ""}
                  onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="field-label">Hesap tipi</label>
                <select
                  className="field"
                  value={draft.accountType}
                  onChange={(e) => setDraft({ ...draft, accountType: e.target.value })}
                >
                  <option value="CORPORATE">Kurumsal</option>
                  <option value="INDIVIDUAL">Bireysel</option>
                </select>
              </div>
              <div>
                <label className="field-label">Yetki</label>
                <select
                  className="field"
                  value={draft.role}
                  onChange={(e) => setDraft({ ...draft, role: e.target.value })}
                >
                  <option value="CUSTOMER">Müşteri</option>
                  <option value="ADMIN">Yönetici</option>
                </select>
              </div>
            </div>

            <div>
              <label className="field-label">Özel indirim (%)</label>
              <input
                className="field spec max-w-32"
                inputMode="decimal"
                placeholder="yok"
                value={draft.discountRate ?? ""}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    discountRate: e.target.value.trim() ? Number(e.target.value) : null,
                  })
                }
              />
              <p className="text-ink-muted mt-1 text-xs">
                Kademe fiyatının üzerine uygulanır. Boş bırakılırsa indirim yok.
              </p>
            </div>

            <label className="text-ink-soft flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="accent-flame-500 size-4"
                checked={draft.isTrusted}
                onChange={(e) => setDraft({ ...draft, isTrusted: e.target.checked })}
              />
              Cari müşteri (havale ile ödeyebilir)
            </label>

            {error && <p className="text-flame-600 text-sm">{error}</p>}

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
                Vazgeç
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const result = await updateCustomer(draft);
                    if (result.ok) {
                      setOpen(false);
                      router.refresh();
                    } else {
                      setError(result.error);
                    }
                  })
                }
              >
                {pending ? "Kaydediliyor…" : "Kaydet"}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
