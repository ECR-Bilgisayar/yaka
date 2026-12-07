import { NextResponse } from "next/server";

import { sendCartReminders } from "@/lib/cart-reminders";

/**
 * Terk edilen sepet hatırlatmalarını gönderen zamanlanmış görev.
 *
 * Vercel Cron (vercel.json) `Authorization: Bearer <CRON_SECRET>` başlığıyla
 * çağırır. Başka bir zamanlayıcı (cron-job.org, sunucu crontab'ı) da aynı
 * başlıkla çağırabilir. CRON_SECRET tanımlı değilse görev çalışmaz — açık
 * bırakılırsa herkes tetikleyebilirdi.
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

  const result = await sendCartReminders();
  console.info("[cron] sepet hatırlatma", result);
  return NextResponse.json(result);
}
