/**
 * Formlara görünmez bot tuzağı. İki parça:
 *   - "website" alanı: insan görmez (ekran okuyucudan da gizli), basit botlar
 *     her alanı doldurduğu için doldurur.
 *   - "_t": formun sunucuda çizildiği an. Form birkaç saniyeden kısa sürede
 *     gönderildiyse insan değildir.
 * Sunucu tarafında `isLikelyBot` ile kontrol edilir (src/lib/bot-trap.ts).
 */
export function BotTrap({ renderedAt }: { renderedAt: number }) {
  return (
    <div
      aria-hidden
      style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}
    >
      <label>
        Web sitesi
        <input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
      </label>
      <input type="hidden" name="_t" value={renderedAt} />
    </div>
  );
}
