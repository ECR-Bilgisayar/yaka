"use client";

import { useState, useTransition } from "react";

import { saveSettings } from "../actions";

export type SettingRow = {
  key: string;
  label: string;
  value: string | number | boolean | null;
};

type Group = { title: string; hint?: string; rows: SettingRow[] };

/** Sayısal ayarlar metin kutusunda sayı olarak doğrulanır */
const NUMERIC_KEYS = new Set([
  "tax_rate",
  "min_order_quantity",
  "quote_threshold_quantity",
  "production_days",
  "express_production_days",
  "proof_expiry_days",
  "proof_second_reminder_days",
  "included_revisions",
  "shipping_flat_fee",
  "free_shipping_threshold",
  "abandoned_cart_delay_hours",
]);

export function SettingsForm({ groups }: { groups: Group[] }) {
  const [drafts, setDrafts] = useState<Record<string, string | boolean>>(() =>
    Object.fromEntries(
      groups.flatMap((group) =>
        group.rows.map((row) => [
          row.key,
          typeof row.value === "boolean" ? row.value : (row.value?.toString() ?? ""),
        ]),
      ),
    ),
  );

  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  function handleSave() {
    setMessage(null);
    startTransition(async () => {
      const entries = Object.entries(drafts).map(([key, draft]) => {
        if (typeof draft === "boolean") return { key, value: draft };
        const trimmed = draft.trim();
        if (!trimmed) return { key, value: null };
        if (NUMERIC_KEYS.has(key)) {
          const numeric = Number(trimmed.replace(",", "."));
          return { key, value: Number.isFinite(numeric) ? numeric : null };
        }
        return { key, value: trimmed };
      });

      const result = await saveSettings({ entries });
      setMessage(
        result.ok
          ? { tone: "ok", text: "Ayarlar kaydedildi." }
          : { tone: "error", text: result.error },
      );
    });
  }

  return (
    <div className="space-y-6">
      {groups.map((group) => (
        <section key={group.title} className="panel overflow-hidden">
          <div className="border-line border-b px-4 py-3">
            <h2 className="text-base font-semibold">{group.title}</h2>
            {group.hint && <p className="text-ink-muted mt-1 text-sm">{group.hint}</p>}
          </div>

          <div className="divide-line-soft divide-y">
            {group.rows.map((row) => {
              const draft = drafts[row.key];
              const isBoolean = typeof draft === "boolean";

              return (
                <div
                  key={row.key}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <label htmlFor={row.key} className="text-ink-soft min-w-0 flex-1 text-sm">
                    {row.label}
                  </label>

                  {isBoolean ? (
                    <input
                      id={row.key}
                      type="checkbox"
                      className="accent-flame-500 size-4"
                      checked={draft}
                      onChange={(event) =>
                        setDrafts((prev) => ({ ...prev, [row.key]: event.target.checked }))
                      }
                    />
                  ) : (
                    <input
                      id={row.key}
                      type="text"
                      inputMode={NUMERIC_KEYS.has(row.key) ? "decimal" : undefined}
                      className={`field max-w-64 py-2 ${NUMERIC_KEYS.has(row.key) ? "spec" : ""}`}
                      placeholder="—"
                      value={draft}
                      onChange={(event) =>
                        setDrafts((prev) => ({ ...prev, [row.key]: event.target.value }))
                      }
                    />
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}

      <div className="border-line bg-paper-raised sticky bottom-0 flex items-center justify-end gap-3 border-t px-4 py-3">
        {message && (
          <span
            className={`text-sm ${message.tone === "ok" ? "text-sage-600" : "text-flame-600"}`}
            role="status"
          >
            {message.text}
          </span>
        )}
        <button type="button" className="btn btn-primary" onClick={handleSave} disabled={pending}>
          {pending ? "Kaydediliyor…" : "Ayarları kaydet"}
        </button>
      </div>
    </div>
  );
}
