import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatLira } from "@/lib/money";
import { ORDER_STATUS_META, orderStatusBadgeClass } from "@/lib/order-status";
import { TrackOnMount } from "@/components/analytics";
import { awaitsCustomerConfirmation } from "@/lib/order-requirements";
import { ReorderButton } from "./_components/reorder-button";

export const metadata = { title: "Siparişlerim" };

export default async function AccountOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ hosgeldin?: string }>;
}) {
  const { hosgeldin } = await searchParams;
  const user = await getCurrentUser();
  if (!user) redirect("/giris?devam=/hesabim");

  const orders = await prisma.order.findMany({
    where: { userId: user.id, status: { not: "DRAFT" } },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      orderNumber: true,
      status: true,
      grandTotal: true,
      termsAcceptedAt: true,
      billingSnapshot: true,
      user: { select: { accountType: true } },
      quote: { select: { id: true } },
      createdAt: true,
      _count: { select: { items: true } },
    },
  });

  if (orders.length === 0) {
    return (
      <div className="panel px-6 py-16 text-center">
        {hosgeldin && <TrackOnMount event={{ name: "sign_up", params: { method: "e-posta" } }} />}
        <p className="text-ink-soft">Henüz siparişiniz yok.</p>
        <Link href="/" className="btn btn-primary mt-5">
          Ürünlere göz at
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {orders.map((order) => (
        <article key={order.id} className="panel px-5 py-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <Link
                href={`/hesabim/${order.orderNumber}`}
                className="spec text-lg font-semibold hover:underline"
              >
                {order.orderNumber}
              </Link>
              <p className="text-ink-muted spec mt-1 text-xs">
                {order.createdAt.toLocaleDateString("tr-TR")} · {order._count.items} kalem
              </p>
            </div>

            <div className="flex items-center gap-3">
              <span className={`badge ${orderStatusBadgeClass(order.status)}`}>
                {ORDER_STATUS_META[order.status].label}
              </span>
              <span className="spec font-semibold">{formatLira(order.grandTotal)}</span>
            </div>
          </div>

          {awaitsCustomerConfirmation(order) ? (
            <p className="text-flame-700 mt-3 text-sm">
              Siparişinizi onaylamanız bekleniyor.{" "}
              <Link
                href={`/hesabim/${order.orderNumber}#sozlesme`}
                className="font-medium underline"
              >
                Onayla
              </Link>
            </p>
          ) : (
            ORDER_STATUS_META[order.status].hint && (
              <p className="text-ink-soft mt-3 text-sm">{ORDER_STATUS_META[order.status].hint}</p>
            )
          )}

          <div className="border-line-soft mt-4 flex flex-wrap items-center justify-end gap-4 border-t pt-4">
            <Link
              href={`/hesabim/${order.orderNumber}`}
              className="text-ink-soft text-sm hover:underline"
            >
              Detay
            </Link>
            <ReorderButton orderId={order.id} />
          </div>
        </article>
      ))}
    </div>
  );
}
