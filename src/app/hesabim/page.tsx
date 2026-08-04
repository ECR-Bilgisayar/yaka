import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatLira } from "@/lib/money";
import { ORDER_STATUS_META, orderStatusBadgeClass } from "@/lib/order-status";

export const metadata = { title: "Hesabım" };

export default async function AccountPage() {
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
      createdAt: true,
      _count: { select: { items: true } },
    },
  });

  return (
    <div className="shell py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Hesabım</h1>
          <p className="text-ink-muted mt-1 text-sm">{user.email}</p>
        </div>
        {user.role === "ADMIN" && (
          <Link href="/yonetim" className="btn btn-ghost">
            Yönetim paneli
          </Link>
        )}
      </div>

      <section className="panel mt-6 overflow-hidden">
        <h2 className="border-line border-b px-4 py-3 text-base font-semibold">Siparişlerim</h2>

        {orders.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <p className="text-ink-muted text-sm">Henüz siparişiniz yok.</p>
            <Link href="/" className="btn btn-primary mt-4">
              Sipariş oluştur
            </Link>
          </div>
        ) : (
          <ul className="divide-line-soft divide-y">
            {orders.map((order) => (
              <li key={order.id} className="flex flex-wrap items-center gap-3 px-4 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="spec font-medium">{order.orderNumber}</p>
                  <p className="text-ink-muted spec text-xs">
                    {order.createdAt.toLocaleDateString("tr-TR")} · {order._count.items} kalem
                  </p>
                </div>
                <span className={`badge ${orderStatusBadgeClass(order.status)}`}>
                  {ORDER_STATUS_META[order.status].label}
                </span>
                <span className="spec font-medium">{formatLira(order.grandTotal)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
