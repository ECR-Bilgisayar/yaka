/**
 * Bot tuzağının sunucu tarafı (bkz. src/components/bot-trap.tsx).
 *
 * Tuzağa düşen isteğe hata DÖNÜLMEZ; başarılıymış gibi yanıt verilir ama
 * hiçbir şey yapılmaz — bot farkı anlayıp yöntem değiştirmesin.
 */

/** Gerçek bir insanın formu doldurup göndermesi için gereken en kısa süre */
const MIN_FILL_MS = 2000;

export function isLikelyBot(formData: FormData): boolean {
  const honeypot = formData.get("website");
  if (typeof honeypot === "string" && honeypot.trim().length > 0) return true;

  const started = Number(formData.get("_t"));
  // Damga yoksa (eski sayfa, JS kapalı önbellek) yalnızca bal küpüne bakılır
  if (!Number.isFinite(started) || started <= 0) return false;
  const elapsed = Date.now() - started;
  return elapsed >= 0 && elapsed < MIN_FILL_MS;
}

/** Sayfanın çizildiği an — formun <BotTrap renderedAt> değeri */
export function formRenderedAt() {
  return Date.now();
}
