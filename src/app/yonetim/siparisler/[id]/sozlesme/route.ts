import { requireAdmin } from "@/lib/auth";
import { loadContract, renderContractHtml } from "@/lib/contract";

/** Siparişin onaylanan sözleşmesi — yönetici görünümü */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  if (!admin) return new Response("Yetkisiz", { status: 403 });

  const { id } = await params;
  const loaded = await loadContract({ id });
  if (!loaded?.contract) {
    return new Response("Bu sipariş için onaylanmış sözleşme yok.", { status: 404 });
  }

  return new Response(renderContractHtml(loaded.contract), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
