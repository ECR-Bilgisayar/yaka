import Link from "next/link";

import { prisma } from "@/lib/prisma";
import { formatLira } from "@/lib/money";
import { ORDER_STATUS_META, orderStatusBadgeClass } from "@/lib/order-status";
import type { OrderStatus } from "@/generated/prisma/enums";

export const metadata = { title: "Siparişler" };

const WITHOUT_INVOICE = {
  paidAt: { not: null },
  status: { not: "CANCELLED" as const },
  invoices: { none: {} },
};

const FILTERS: Array<{ value: string; label: string }> = [
  { value: "", label: "Tümü" },
  { value: "AWAITING_PAYMENT", label: "Ödeme bekliyor" },
  { value: "PROOF_SENT", label: "Onay bekliyor" },
  { value: "IN_PRODUCTION", label: "Üretimde" },
  { value: "SHIPPED", label: "Kargoda" },
  { value: "DELIVERED", label: "Teslim edildi" },
  { value: "faturasiz", label: "Faturası yüklenmemiş" },
];

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ durum?: string; ara?: string }>;
}) {
  const params = await searchParams;
  const status = params.durum as OrderStatus | undefined;
  // Ödemesi alınmış, iptal edilmemiş ama faturası henüz yüklenmemiş siparişler
  const withoutInvoice = params.durum === "faturasiz";
  const query = params.ara?.trim();

  const orders = await prisma.order.findMany({
    where: {
      ...(status && status in ORDER_STATUS_META ? { status } : {}),
      ...(withoutInvoice ? WITHOUT_INVOICE : {}),
      ...(query
        ? {
            OR: [
              { orderNumber: { contains: query, mode: "insensitive" as const } },
              { contactName: { contains: query, mode: "insensitive" as const } },
              { contactEmail: { contains: query, mode: "insensitive" as const } },
              { user: { name: { contains: query, mode: "insensitive" as const } } },
              {
                user: {
                  company: { companyName: { contains: query, mode: "insensitive" as const } },
                },
              },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      orderNumber: true,
      status: true,
      paymentMethod: true,
      grandTotal: true,
      createdAt: true,
      promisedAt: true,
      contactName: true,
      user: { select: { name: true, company: { select: { companyName: true } } } },
      _count: { select: { items: true } },
    },
  });

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Siparişler</h1>
        <p className="text-ink-muted mt-1 text-sm">{orders.length} kayıt listeleniyor.</p>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((filter) => {
          const active = (params.durum ?? "") === filter.value;
          const href = filter.value
            ? `/yonetim/siparisler?durum=${filter.value}`
            : "/yonetim/siparisler";
          return (
            <Link
              key={filter.label}
              href={href}
              className={`rounded-[6px] border px-3 py-1.5 text-sm transition-colors ${
                active
                  ? "border-ink bg-ink text-paper"
                  : "border-line bg-paper-raised text-ink-soft hover:border-flame-500"
              }`}
            >
              {filter.label}
            </Link>
          );
        })}
      </div>

      <form className="flex gap-2" action="/yonetim/siparisler">
        {params.durum && <input type="hidden" name="durum" value={params.durum} />}
        <input
          type="search"
          name="ara"
          defaultValue={query ?? ""}
          placeholder="Sipariş no, firma veya kişi ara"
          className="field max-w-sm"
        />
        <button type="submit" className="btn btn-ghost">
          Ara
        </button>
      </form>

      <section className="panel overflow-hidden">
        {orders.length === 0 ? (
          <p className="text-ink-muted px-4 py-12 text-center text-sm">
            Bu filtreyle eşleşen sipariş yok.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="text-ink-muted border-line border-b text-left text-xs uppercase">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Sipariş</th>
                  <th className="px-4 py-2.5 font-medium">Müşteri</th>
                  <th className="px-4 py-2.5 font-medium">Durum</th>
                  <th className="px-4 py-2.5 font-medium">Ödeme</th>
                  <th className="px-4 py-2.5 text-right font-medium">Kalem</th>
                  <th className="px-4 py-2.5 text-right font-medium">Tutar</th>
                  <th className="px-4 py-2.5 text-right font-medium">Tarih</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr
                    key={order.id}
                    className="border-line-soft hover:bg-paper-sunken/60 border-b last:border-0"
                  >
                    <td className="px-4 py-3">
                      <Link
                        href={`/yonetim/siparisler/${order.id}`}
                        className="spec text-ink font-medium hover:underline"
                      >
                        {order.orderNumber}
                      </Link>
                    </td>
                    <td className="text-ink-soft px-4 py-3">
                      {order.user?.company?.companyName ??
                        order.user?.name ??
                        order.contactName ??
                        "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`badge ${orderStatusBadgeClass(order.status)}`}>
                        {ORDER_STATUS_META[order.status].label}
                      </span>
                      {order.promisedAt &&
                        ["PROOF_APPROVED", "IN_PRODUCTION"].includes(order.status) && (
                          <p className="text-ink-muted spec mt-1 text-xs">
                            kargo hedefi{" "}
                            {order.promisedAt.toLocaleDateString("tr-TR", {
                              timeZone: "Europe/Istanbul",
                            })}
                          </p>
                        )}
                    </td>
                    <td className="text-ink-soft px-4 py-3 text-xs">
                      {order.paymentMethod === "MOKA" ? "Kredi kartı" : "Havale/EFT"}
                    </td>
                    <td className="spec px-4 py-3 text-right">{order._count.items}</td>
                    <td className="spec px-4 py-3 text-right font-medium">
                      {formatLira(order.grandTotal)}
                    </td>
                    <td className="text-ink-muted spec px-4 py-3 text-right text-xs">
                      {order.createdAt.toLocaleDateString("tr-TR")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
