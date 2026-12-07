"use client";

import Link from "next/link";
import { useSyncExternalStore, useState } from "react";

/**
 * Çerez bildirimi.
 *
 * Site şu an yalnızca zorunlu çerez kullanıyor (oturum). KVKK'ya göre zorunlu
 * çerez için açık rıza gerekmez ama aydınlatma gerekir; bu bant onu yapıyor.
 *
 * Tercih "cerez_tercihi" çerezinde saklanır: "all" ya da "essential".
 * İleride analitik / reklam etiketi eklendiğinde yalnızca "all" seçilmişse
 * yüklenmeli — `hasAnalyticsConsent()` bunun için.
 */

const COOKIE_NAME = "cerez_tercihi";
const ONE_YEAR = 60 * 60 * 24 * 365;

type Choice = "all" | "essential";

function readChoice(): Choice | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${COOKIE_NAME}=([^;]*)`));
  const value = match?.[1];
  return value === "all" || value === "essential" ? value : null;
}

export function hasAnalyticsConsent(): boolean {
  if (typeof document === "undefined") return false;
  return readChoice() === "all";
}

// Sunucuda bant hiç çizilmez; tarayıcıda çerez okunduktan sonra karar verilir
const subscribe = () => () => {};

export function CookieNotice({ policyHref }: { policyHref: string | null }) {
  const stored = useSyncExternalStore(
    subscribe,
    () => readChoice(),
    () => "pending" as const,
  );
  const [dismissed, setDismissed] = useState(false);

  if (stored !== null || dismissed) return null;

  function choose(choice: Choice) {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${COOKIE_NAME}=${choice}; Max-Age=${ONE_YEAR}; Path=/; SameSite=Lax${secure}`;
    setDismissed(true);
  }

  return (
    <div
      role="region"
      aria-label="Çerez bildirimi"
      className="border-line bg-paper-raised fixed inset-x-3 bottom-3 z-50 mx-auto max-w-3xl rounded-md border px-4 py-4 sm:inset-x-6 sm:px-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-ink-soft text-sm">
          Sitemizde oturumunuzu ve sepetinizi hatırlamak için zorunlu çerezler kullanıyoruz.
          {policyHref ? (
            <>
              {" "}
              Ayrıntılar için{" "}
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
            onClick={() => choose("essential")}
            className="btn btn-ghost px-3 py-2 text-sm"
          >
            Yalnızca zorunlu
          </button>
          <button
            type="button"
            onClick={() => choose("all")}
            className="btn btn-primary px-3 py-2 text-sm"
          >
            Kabul et
          </button>
        </div>
      </div>
    </div>
  );
}
