import fs from "node:fs";
import path from "node:path";
import Image from "next/image";
import Link from "next/link";

/**
 * Marka kilidi.
 *
 * public/logo.png varsa logo, yoksa yazı gösterilir. Dosya varlığı sunucuda
 * kontrol ediliyor ki logo eklenmemişken kırık görsel çıkmasın.
 */

export const BRAND_NAME = "ECR Etkinlik Bilgisayar";

/** Logonun kendi oranı — 6000 × 1601 */
const LOGO_RATIO = 6000 / 1601;

export function hasLogo() {
  try {
    return fs.existsSync(path.join(process.cwd(), "public", "logo.png"));
  } catch {
    return false;
  }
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
      src="/logo.png"
      alt={BRAND_NAME}
      width={Math.round(height * LOGO_RATIO)}
      height={height}
      priority={priority}
      // Koyu zeminde siyah metin okunmaz; logo tek renk beyaza çevrilir
      className={onDark ? "brightness-0 invert" : undefined}
      style={{ height, width: "auto" }}
    />
  ) : (
    <span
      className={`font-display text-lg font-semibold tracking-tight ${
        onDark ? "text-paper" : "text-ink"
      }`}
    >
      {BRAND_NAME}
    </span>
  );

  if (!href) return <span className={className}>{content}</span>;

  return (
    <Link href={href} className={`inline-flex items-center ${className}`} aria-label={BRAND_NAME}>
      {content}
    </Link>
  );
}
