import { getCurrentUser } from "@/lib/auth";
import { exportAccountData } from "@/lib/account-data";
import { hit, tooManyMessage } from "@/lib/rate-limit";

/** KVKK: kullanıcının kendisi hakkında tutulan veriler (JSON indirme) */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response("Giriş yapmanız gerekiyor.", { status: 401 });

  const limited = await hit("accountData", user.id);
  if (!limited.ok) return new Response(tooManyMessage(limited.retryAfterSeconds), { status: 429 });

  const data = await exportAccountData(user.id);
  if (!data) return new Response("Hesap bulunamadı.", { status: 404 });

  const day = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="verilerim-${day}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
