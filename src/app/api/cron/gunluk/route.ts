import { NextResponse } from "next/server";

import { sendCartReminders } from "@/lib/cart-reminders";
import { sendProofReminders } from "@/lib/proof-reminders";
import { purgeRateLimits } from "@/lib/rate-limit";

/**
 * Günlük zamanlanmış görev:
 *   - terk edilen sepet hatırlatması (panelden açılırsa)
 *   - süresi dolan baskı onayı hatırlatması
 *   - eski istek sınırı sayaçlarının temizliği
 *
 * Vercel Cron (vercel.json) `Authorization: Bearer <CRON_SECRET>` başlığıyla
 * çağırır; başka bir zamanlayıcı da aynı başlıkla çağırabilir. Tek uç nokta:
 * Vercel'in ücretsiz planı görev sayısını sınırlıyor. CRON_SECRET tanımlı
 * değilse çalışmaz — açık bırakılırsa herkes tetikleyebilirdi.
 */
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET tanımlı değil." }, { status: 503 });
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Yetkisiz." }, { status: 401 });
  }

  // Biri hata verirse diğeri yine çalışsın
  const [cart, proof, purge] = await Promise.allSettled([
    sendCartReminders(),
    sendProofReminders(),
    purgeRateLimits(),
  ]);
  const result = {
    sepetHatirlatma: cart.status === "fulfilled" ? cart.value : { error: String(cart.reason) },
    onayHatirlatma: proof.status === "fulfilled" ? proof.value : { error: String(proof.reason) },
    sayacTemizligi:
      purge.status === "fulfilled" ? { silinen: purge.value } : { error: String(purge.reason) },
  };
  console.info("[cron] günlük", JSON.stringify(result));

  const failed = [cart, proof, purge].some((task) => task.status === "rejected");
  return NextResponse.json(result, { status: failed ? 500 : 200 });
}
