import fs from "node:fs";
import path from "node:path";
import Image from "next/image";
import Link from "next/link";

import { SITE_NAME } from "@/lib/site";

/**
 * Marka kilidi.
 *
 * public/site-logo.png varsa logo, yoksa "Logolu Yaka İpi" yazı logosu
 * gösterilir. Dosya varlığı sunucuda kontrol ediliyor ki logo eklenmemişken
 * kırık görsel çıkmasın.
 *
 * public/logo.png ECR Etkinlik Bilgisayar logosu — sitenin markası değil,
 * işletmeci şirketin logosu. Footer'da "bir ECR Etkinlik Bilgisayar
 * kuruluşudur" satırında kullanılıyor. 3B modeldeki baskı site logosunu kullanır.
 */

export const BRAND_NAME = SITE_NAME;

/** Site logosunun oranı — 2560 × 640 (genişlik / yükseklik) */
const SITE_LOGO_RATIO = 4;
/** ECR logosunun kendi oranı — 6000 × 1601 */
const OPERATOR_LOGO_RATIO = 6000 / 1601;

function publicFileExists(name: string) {
  try {
    return fs.existsSync(path.join(process.cwd(), "public", name));
  } catch {
    return false;
  }
}

export function hasLogo() {
  return publicFileExists("site-logo.png");
}

export function hasOperatorLogo() {
  return publicFileExists("logo.png");
}

/** İşletmeci şirket logosu (ECR) — footer'da küçük imza olarak */
export function OperatorLogo({ height = 28, onDark = false }: { height?: number; onDark?: boolean }) {
  if (!hasOperatorLogo()) return null;
  return (
    <Image
      src="/logo.png"
      alt="ECR Etkinlik Bilgisayar"
      width={Math.round(height * OPERATOR_LOGO_RATIO)}
      height={height}
      className={onDark ? "brightness-0 invert" : undefined}
      // Genişlik de açıkça verilir: "auto" kesirli piksel üretince (89,94)
      // Next.js yalnızca yüksekliğin değiştiğini sanıp uyarı veriyor
      style={{ height, width: Math.round(height * OPERATOR_LOGO_RATIO) }}
    />
  );
}

export function Brand({
  href = "/",
  className = "",
  height = 44,
  onDark = false,
  priority = false,
}: {
  href?: string | null;
  className?: string;
  height?: number;
  onDark?: boolean;
  priority?: boolean;
}) {
  const content = hasLogo() ? (
    <Image
      src="/site-logo.png"
      alt={BRAND_NAME}
      width={Math.round(height * SITE_LOGO_RATIO)}
      height={height}
      priority={priority}
      // Koyu zeminde siyah metin okunmaz; logo tek renk beyaza çevrilir
      className={onDark ? "brightness-0 invert" : undefined}
      style={{ height, width: Math.round(height * SITE_LOGO_RATIO) }}
    />
  ) : (
    <Wordmark height={height} onDark={onDark} />
  );

  if (!href) return <span className={className}>{content}</span>;

  return (
    <Link href={href} className={`inline-flex items-center ${className}`} aria-label={BRAND_NAME}>
      {content}
    </Link>
  );
}

/**
 * Yazı logosu: "Logolu Yaka İpi" + altında alan adı. Logo dosyası gelene
 * kadar sitenin markası bu. Yükseklik prop'u logoyla aynı alanı kaplasın diye
 * yazı boyutuna çevriliyor.
 */
function Wordmark({ height, onDark }: { height: number; onDark: boolean }) {
  const titleSize = Math.round(height * 0.5);
  return (
    <span className="inline-flex flex-col justify-center leading-none" style={{ height }}>
      <span
        className={`font-display font-semibold tracking-tight ${onDark ? "text-paper" : "text-ink"}`}
        style={{ fontSize: titleSize }}
      >
        Logolu Yaka <span className="text-flame-500">İpi</span>
      </span>
      <span
        className={`spec mt-1 tracking-wide ${onDark ? "text-paper/60" : "text-ink-muted"}`}
        style={{ fontSize: Math.max(10, Math.round(height * 0.24)) }}
      >
        logoluyakaipi.com
      </span>
    </span>
  );
}
