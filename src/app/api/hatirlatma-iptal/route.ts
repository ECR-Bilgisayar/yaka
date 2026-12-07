import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { verifyUnsubscribeToken } from "@/lib/cart-reminders";

/**
 * E-posta istemcilerinin "abonelikten çık" düğmesi (RFC 8058 tek tık).
 * Yalnızca POST: bağlantı tarayıcılar ya da güvenlik tarayıcıları tarafından
 * önceden açıldığında (GET) yanlışlıkla çıkış yapılmasın.
 */
export async function POST(request: Request) {
  const url = new URL(request.url);
  const userId = url.searchParams.get("u") ?? "";
  const token = url.searchParams.get("t") ?? "";

  if (!userId || !token || !verifyUnsubscribeToken(userId, token)) {
    return NextResponse.json({ error: "Geçersiz bağlantı." }, { status: 400 });
  }

  await prisma.user.updateMany({ where: { id: userId }, data: { remindersOptOut: true } });
  return NextResponse.json({ ok: true });
}
