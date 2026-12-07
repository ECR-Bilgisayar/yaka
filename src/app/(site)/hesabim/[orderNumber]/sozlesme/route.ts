import { getCurrentUser } from "@/lib/auth";
import { loadContract, renderContractHtml } from "@/lib/contract";

/** Müşterinin onayladığı sözleşme — yalnızca siparişin sahibi görür */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ orderNumber: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return new Response("Giriş yapmanız gerekiyor.", { status: 401 });

  const { orderNumber } = await params;
  const loaded = await loadContract({ orderNumber });
  if (!loaded || loaded.order.userId !== user.id) {
    return new Response("Sipariş bulunamadı.", { status: 404 });
  }
  if (!loaded.contract) {
    return new Response("Bu sipariş için sözleşme henüz onaylanmadı.", { status: 404 });
  }

  return new Response(renderContractHtml(loaded.contract), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
