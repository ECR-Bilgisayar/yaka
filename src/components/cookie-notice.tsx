"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";

import { CONSENT_COOKIE, CONSENT_EVENT, readConsent } from "@/lib/analytics";

/**
 * Çerez bildirimi ve tercih.
 *
 * Zorunlu çerez (oturum, sepet) için rıza gerekmez, aydınlatma gerekir.
 * Analitik (Google Analytics / Ads) panelden açılmışsa bant bunu ayrıca
 * söyler; analiz etiketi yalnızca "Kabul et" seçilirse yüklenir.
 *
 * Tercih "cerez_tercihi" çerezinde: "all" ya da "essential". Footer'daki
 * "Çerez tercihleri" çerezi silip bandı yeniden açar.
 */

const ONE_YEAR = 60 * 60 * 24 * 365;

function subscribe(onChange: () => void) {
  window.addEventListener(CONSENT_EVENT, onChange);
  return () => window.removeEventListener(CONSENT_EVENT, onChange);
}

function writeConsent(value: "all" | "essential" | null) {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie =
    value === null
      ? `${CONSENT_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax${secure}`
      : `${CONSENT_COOKIE}=${value}; Max-Age=${ONE_YEAR}; Path=/; SameSite=Lax${secure}`;
  if (value !== "all") clearAnalyticsCookies();
  window.dispatchEvent(new Event(CONSENT_EVENT));
}

/** Rıza geri alınınca Google'ın bıraktığı çerezler de silinir (_ga, _gid, _gcl…) */
function clearAnalyticsCookies() {
  const host = window.location.hostname;
  // Google çerezi kök alan adına yazar: logoluyakaipi.com ve .logoluyakaipi.com
  const domains = ["", host, `.${host.split(".").slice(-2).join(".")}`];
  for (const pair of document.cookie.split("; ")) {
    const name = pair.split("=")[0];
    if (!/^(_ga|_gid|_gat|_gcl)/.test(name)) continue;
    for (const domain of domains) {
      document.cookie = `${name}=; Max-Age=0; Path=/${domain ? `; Domain=${domain}` : ""}`;
    }
  }
}

export function CookieNotice({
  policyHref,
  analyticsEnabled,
}: {
  policyHref: string | null;
  analyticsEnabled: boolean;
}) {
  // Sunucuda bant çizilmez; tarayıcıda çerez okunduktan sonra karar verilir
  const stored = useSyncExternalStore(subscribe, readConsent, () => "pending" as const);
  if (stored !== null) return null;

  return (
    <div
      role="region"
      aria-label="Çerez bildirimi"
      className="border-line bg-paper-raised fixed inset-x-3 bottom-3 z-50 mx-auto max-w-3xl rounded-md border px-4 py-4 sm:inset-x-6 sm:px-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-ink-soft text-sm">
          Oturumunuzu ve sepetinizi hatırlamak için zorunlu çerezler kullanıyoruz.
          {analyticsEnabled &&
            " Onay verirseniz siteyi geliştirmek ve reklamlarımızın etkisini ölçmek için Google analiz çerezlerini de kullanırız."}
          {policyHref ? (
            <>
              {" "}
              Ayrıntılar:{" "}
              <Link href={policyHref} className="text-ink underline">
                Çerez Politikası
              </Link>
              .
            </>
          ) : null}
        </p>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={() => writeConsent("essential")}
            className="btn btn-ghost px-3 py-2 text-sm"
          >
            Yalnızca zorunlu
          </button>
          <button
            type="button"
            onClick={() => writeConsent("all")}
            className="btn btn-primary px-3 py-2 text-sm"
          >
            Kabul et
          </button>
        </div>
      </div>
    </div>
  );
}

/** Footer bağlantısı: tercihi siler, bant yeniden açılır */
export function CookiePreferencesButton({ className }: { className?: string }) {
  return (
    <button type="button" className={className} onClick={() => writeConsent(null)}>
      Çerez tercihleri
    </button>
  );
}
