import Link from "next/link";

import { prisma } from "@/lib/prisma";
import { formatLira } from "@/lib/money";
import { ORDER_STATUS_META, orderStatusBadgeClass } from "@/lib/order-status";
import { overdueProofFilter } from "@/lib/order-workflow";
import { loadSettings, readBoolean } from "@/lib/settings";

export default async function AdminDashboard() {
  const [
    openOrders,
    awaitingProof,
    inProduction,
    newQuotes,
    missingPrices,
    recent,
    todo,
    withoutInvoice,
  ] = await Promise.all([
    prisma.order.count({
      where: { status: { notIn: ["DELIVERED", "CANCELLED", "DRAFT"] } },
    }),
    prisma.order.count({ where: { status: "PROOF_SENT" } }),
    prisma.order.count({ where: { status: "IN_PRODUCTION" } }),
    prisma.quoteRequest.count({ where: { status: "NEW" } }),
    prisma.priceTier.count({ where: { unitPrice: 0 } }),
    prisma.order.findMany({
      take: 8,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        grandTotal: true,
        createdAt: true,
        contactName: true,
        user: { select: { name: true, company: { select: { companyName: true } } } },
      },
    }),
    // Bizden bir adım bekleyen siparişler
    prisma.order.findMany({
      where: {
        OR: [
          { transferNote: { some: { status: "DECLARED" } } },
          overdueProofFilter(),
          {
            status: {
              in: ["PAYMENT_RECEIVED", "PROOF_PENDING", "REVISION_REQUESTED", "PROOF_APPROVED"],
            },
          },
        ],
      },
      orderBy: { updatedAt: "asc" },
      take: 20,
      select: {
        id: true,
        orderNumber: true,
        status: true,
        updatedAt: true,
        contactName: true,
        transferNote: { where: { status: "DECLARED" }, select: { id: true }, take: 1 },
        user: { select: { name: true, company: { select: { companyName: true } } } },
      },
    }),
    // Ödemesi alınmış ama faturası yüklenmemiş (DIA'dan kesilip eklenecek)
    prisma.order.count({
      where: { paidAt: { not: null }, status: { not: "CANCELLED" }, invoices: { none: {} } },
    }),
  ]);

  const proofRequired = readBoolean(
    await loadSettings(["proof_required"]),
    "proof_required",
    true,
  );

  /** Siparişte bizden beklenen iş */
  function nextAction(order: (typeof todo)[number]) {
    if (order.transferNote.length > 0) return "Havale bildirimini kontrol et";
    switch (order.status) {
      case "PAYMENT_RECEIVED":
        return proofRequired ? "Onay görselini hazırla ve gönder" : "Üretime al";
      case "PROOF_PENDING":
        return "Onay görselini hazırla ve gönder";
      case "REVISION_REQUESTED":
        return "Revizyonu yap, yeni sürüm gönder";
      case "PROOF_APPROVED":
        return "Üretime al";
      case "PROOF_SENT":
        return "Onay süresi geçti, müşteriyi ara";
      default:
        return ORDER_STATUS_META[order.status].label;
    }
  }

  const stats = [
    { label: "Açık sipariş", value: openOrders, href: "/yonetim/siparisler" },
    { label: "Onay bekleyen", value: awaitingProof, href: "/yonetim/siparisler?durum=PROOF_SENT" },
    { label: "Üretimde", value: inProduction, href: "/yonetim/siparisler?durum=IN_PRODUCTION" },
    { label: "Yeni teklif talebi", value: newQuotes, href: "/yonetim/teklifler" },
  ];

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-2xl font-bold">Genel Bakış</h1>
        <p className="text-ink-muted mt-1 text-sm">Siparişlerin ve taleplerin anlık durumu.</p>
      </header>

      {missingPrices > 0 && (
        <div className="border-amber-line/30 rounded-[6px] border bg-[#fbf3e3] px-4 py-3.5">
          <p className="text-ink text-sm font-medium">{missingPrices} fiyat kademesi henüz boş.</p>
          <p className="text-ink-soft mt-1 text-sm">
            Fiyat girilmeyen kademelerde site tutar göstermez, müşteriyi teklif formuna yönlendirir.{" "}
            <Link href="/yonetim/fiyatlar" className="text-flame-600 font-medium underline">
              Fiyatları gir
            </Link>
          </p>
        </div>
      )}

      {withoutInvoice > 0 && (
        <div className="panel flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <p className="text-ink-soft text-sm">
            Ödemesi alınan {withoutInvoice} siparişin faturası henüz yüklenmedi.
          </p>
          <Link
            href="/yonetim/siparisler?durum=faturasiz"
            className="text-flame-600 text-sm font-medium"
          >
            Listele →
          </Link>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <Link
            key={stat.label}
            href={stat.href}
            className="panel hover:border-flame-500 block px-4 py-4 transition-colors"
          >
            <p className="text-ink-muted text-xs font-medium tracking-wide uppercase">
              {stat.label}
            </p>
            <p className="spec text-ink mt-2 text-3xl font-bold">{stat.value}</p>
          </Link>
        ))}
      </div>

      {todo.length > 0 && (
        <section className="panel overflow-hidden">
          <h2 className="border-line border-b px-4 py-3 text-base font-semibold">
            Sıradaki işler <span className="text-ink-muted spec font-normal">({todo.length})</span>
          </h2>
          <ul className="divide-line-soft divide-y">
            {todo.map((order) => (
              <li key={order.id}>
                <Link
                  href={`/yonetim/siparisler/${order.id}`}
                  className="hover:bg-paper-sunken/60 flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
                >
                  <span>
                    <span className="spec font-medium">{order.orderNumber}</span>
                    <span className="text-ink-muted">
                      {" "}
                      ·{" "}
                      {order.user?.company?.companyName ??
                        order.user?.name ??
                        order.contactName ??
                        "—"}
                    </span>
                  </span>
                  <span className="text-flame-600 font-medium">{nextAction(order)} →</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="panel overflow-hidden">
        <div className="border-line flex items-center justify-between border-b px-4 py-3">
          <h2 className="text-base font-semibold">Son siparişler</h2>
          <Link href="/yonetim/siparisler" className="text-flame-600 text-sm font-medium">
            Tümü
          </Link>
        </div>

        {recent.length === 0 ? (
          <p className="text-ink-muted px-4 py-8 text-center text-sm">Henüz sipariş yok.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="text-ink-muted border-line border-b text-left text-xs uppercase">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Sipariş</th>
                  <th className="px-4 py-2.5 font-medium">Müşteri</th>
                  <th className="px-4 py-2.5 font-medium">Durum</th>
                  <th className="px-4 py-2.5 text-right font-medium">Tutar</th>
                  <th className="px-4 py-2.5 text-right font-medium">Tarih</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((order) => (
                  <tr key={order.id} className="border-line-soft border-b last:border-0">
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
                    </td>
                    <td className="spec px-4 py-3 text-right">{formatLira(order.grandTotal)}</td>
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
