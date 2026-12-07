"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { closeAccountAction } from "./actions";

/**
 * KVKK: verilerini indirme ve hesabı kapatma. Kapatma iki adımlı: önce
 * neyin silinip neyin kaldığı anlatılır, sonra şifre + onayla kapatılır.
 */
export function PrivacySection({ hasPassword }: { hasPassword: boolean }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      // Başarıda sunucu oturumu kapatıp yönlendirir; dönen yalnızca hatadır
      const result = await closeAccountAction({ password, confirmed });
      if (!result.ok) setError(result.error);
    });
  }

  return (
    <section className="panel px-5 py-5 lg:col-span-2" id="verilerim">
      <h3 className="text-lg">Verileriniz</h3>
      <p className="text-ink-soft mt-2 max-w-2xl text-sm">
        Hesabınızla ilgili tuttuğumuz bilgileri indirebilir ya da hesabınızı kapatabilirsiniz.
        Ayrıntılar{" "}
        <Link href="/kvkk-aydinlatma-metni" className="underline">
          KVKK aydınlatma metninde
        </Link>
        .
      </p>

      <div className="mt-4 flex flex-wrap gap-3">
        {/* Dosya indiren route: istemci tarafı gezinme değil, düz indirme bağlantısı */}
        <a href="/hesabim/bilgiler/verilerim" download className="btn btn-ghost text-sm">
          Verilerimi indir
        </a>
        {!open && (
          <button
            type="button"
            className="btn btn-ghost text-flame-700 text-sm"
            onClick={() => setOpen(true)}
          >
            Hesabımı kapat
          </button>
        )}
      </div>

      {open && (
        <form
          onSubmit={submit}
          className="border-flame-100 bg-flame-50/50 mt-5 max-w-2xl space-y-3 rounded-[6px] border px-4 py-4"
        >
          <h4 className="font-semibold">Hesabı kapat</h4>
          <ul className="text-ink-soft list-disc space-y-1 pl-5 text-sm">
            <li>
              Adınız, telefonunuz, adresleriniz, firma bilgileriniz, sepetiniz ve siparişe bağlı
              olmayan dosyalarınız silinir.
            </li>
            <li>Bu e-posta adresiyle bir daha giriş yapılamaz; tüm cihazlarda oturum kapanır.</li>
            <li>
              Verdiğiniz siparişlerin kayıtları (fatura ve teslimat bilgileriyle) vergi ve ticaret
              mevzuatındaki saklama süreleri boyunca saklanır.
            </li>
            <li>Devam eden bir siparişiniz varsa önce teslim edilmesi gerekir.</li>
            <li>İşlem geri alınamaz. İsterseniz önce verilerinizi indirin.</li>
          </ul>

          {hasPassword && (
            <div className="max-w-xs">
              <label className="field-label" htmlFor="close-password">
                Şifreniz
              </label>
              <input
                id="close-password"
                type="password"
                className="field"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                required
              />
            </div>
          )}

          <label className="text-ink-soft flex items-start gap-2.5 text-sm">
            <input
              type="checkbox"
              className="accent-flame-500 mt-0.5 size-4 shrink-0"
              checked={confirmed}
              onChange={(event) => setConfirmed(event.target.checked)}
            />
            Hesabımın kapatılmasını ve yukarıdaki bilgilerin silinmesini istiyorum.
          </label>

          {error && (
            <p className="border-flame-100 bg-flame-50 text-flame-700 rounded-[6px] border px-3 py-2 text-sm">
              {error}
            </p>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              className="btn btn-primary text-sm"
              disabled={!confirmed || pending || (hasPassword && !password)}
            >
              {pending ? "Kapatılıyor…" : "Hesabımı kalıcı olarak kapat"}
            </button>
            <button
              type="button"
              className="btn btn-ghost text-sm"
              onClick={() => {
                setOpen(false);
                setError(null);
              }}
            >
              Vazgeç
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
