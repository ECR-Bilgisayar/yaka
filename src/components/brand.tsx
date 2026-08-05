import fs from "node:fs";
import path from "node:path";
import Link from "next/link";

/**
 * Marka kilidi.
 *
 * public/logo.png varsa logo, yoksa yazı gösterilir. Dosya henüz eklenmemişken
 * kırık görsel çıkmasın diye varlık kontrolü sunucuda yapılıyor; logo eklendiği
 * anda kod değişikliği gerekmeden devreye giriyor.
 */

export const BRAND_NAME = "ECR Etkinlik Bilgisayar";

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
  height = 32,
  onDark = false,
}: {
  href?: string | null;
  className?: string;
  height?: number;
  onDark?: boolean;
}) {
  const content = hasLogo() ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/logo.png"
      alt={BRAND_NAME}
      style={{ height }}
      className={`w-auto ${onDark ? "brightness-0 invert" : ""}`}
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
    <Link href={href} className={`inline-flex items-center ${className}`}>
      {content}
    </Link>
  );
}
