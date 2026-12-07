import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatLira } from "@/lib/money";
import { ORDER_STATUS_META } from "@/lib/order-status";
import { formatIban } from "@/lib/bank";
import { TrackOnMount } from "@/components/analytics";

export const metadata = { title: "Siparişiniz alındı" };

/** Sipariş son bir saat içinde mi verildi */
function isFresh(createdAt: Date) {
  return Date.now() - createdAt.getTime() < 60 * 60 * 1000;
}

export default async function OrderPlacedPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const { orderNumber } = await params;

  const user = await getCurrentUser();
  if (!user) redirect(`/giris?devam=/siparis/${orderNumber}`);

  const order = await prisma.order.findUnique({
    where: { orderNumber },
    include: { items: { include: { product: { select: { slug: true, kind: true } } } } },
  });

  if (!order) notFound();
  // Başkasının sipariş numarasıyla sayfa açılmasın
  if (order.userId !== user.id && user.role !== "ADMIN") notFound();

  const accounts =
    order.paymentMethod === "BANK_TRANSFER"
      ? await prisma.bankAccount.findMany({
          where: { isActive: true },
          orderBy: { sortOrder: "asc" },
        })
      : [];

  return (
    <div className="shell max-w-3xl py-16">
      <p className="eyebrow">Sipariş alındı</p>
      <h1 className="display-lg mt-5">Teşekkürler, siparişiniz bize ulaştı.</h1>
      {/* Satın alma olayı — GA aynı transaction_id'yi tekrar saymaz; yine de
          sayfa günler sonra yeniden açılırsa gönderilmesin */}
      {order.userId === user.id && isFresh(order.createdAt) && (
        <TrackOnMount
          event={{
            name: "purchase",
            params: {
              transaction_id: order.orderNumber,
              currency: "TRY",
              value: Number(order.subtotal),
              tax: Number(order.taxAmount),
              shipping: Number(order.shippingCost),
              items: order.items.map((item) => ({
                item_id: item.product.slug,
                item_name: item.productName,
                item_category: item.product.kind,
                price: Number(item.unitPrice),
                quantity: item.quantity,
              })),
            },
          }}
        />
      )}

      <p className="lede mt-5">
        Sipariş numaranız <span className="spec text-ink font-semibold">{order.orderNumber}</span>.
        Durumu her zaman hesabınızdan takip edebilirsiniz.
      </p>

      <section className="panel mt-10 overflow-hidden">
        <div className="border-line flex items-center justify-between border-b px-5 py-4">
          <h2 className="text-xl">Sipariş özeti</h2>
          <span className="badge">{ORDER_STATUS_META[order.status].label}</span>
        </div>

        <ul className="divide-line-soft divide-y px-5">
          {order.items.map((item) => (
            <li key={item.id} className="flex justify-between gap-3 py-3 text-sm">
              <div>
                <p className="font-medium">{item.productName}</p>
                <p className="text-ink-muted spec text-xs">
                  {item.quantity} adet × {formatLira(item.unitPrice)}
                </p>
              </div>
              <span className="spec whitespace-nowrap">{formatLira(item.lineTotal)}</span>
            </li>
          ))}
        </ul>

        <dl className="border-line space-y-2 border-t px-5 py-4 text-sm">
          <div className="flex justify-between">
            <dt className="text-ink-soft">Ara toplam</dt>
            <dd className="spec">{formatLira(order.subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-ink-soft">Kargo</dt>
            <dd className="spec">
              {Number(order.shippingCost) === 0 ? "Ücretsiz" : formatLira(order.shippingCost)}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-ink-soft">KDV (%{Number(order.taxRate)})</dt>
            <dd className="spec">{formatLira(order.taxAmount)}</dd>
          </div>
          <div className="border-line flex items-baseline justify-between border-t pt-3">
            <dt className="font-semibold">Toplam</dt>
            <dd className="spec text-xl font-bold">{formatLira(order.grandTotal)}</dd>
          </div>
        </dl>
      </section>

      <section className="panel mt-4 px-5 py-5">
        <h2 className="text-xl">Ödeme</h2>

        {accounts.length > 0 ? (
          <>
            <p className="text-ink-soft mt-2 text-sm">
              Aşağıdaki hesaplardan birine havale/EFT yapıp açıklamaya sipariş numaranızı (
              <span className="spec">{order.orderNumber}</span>) yazın. Ödemeniz ulaştığında baskı
              öncesi onay görselinizi hazırlıyoruz. Havaleyi yaptıktan sonra sipariş sayfanızdan
              bildirirseniz ödemenizi daha hızlı eşleştiririz.
            </p>

            <ul className="divide-line-soft mt-4 divide-y">
              {accounts.map((account) => (
                <li key={account.id} className="py-3">
                  <p className="font-medium">
                    {account.bankName}
                    {account.branch && (
                      <span className="text-ink-muted font-normal"> · {account.branch}</span>
                    )}
                  </p>
                  <p className="spec text-ink-soft text-sm">{formatIban(account.iban)}</p>
                  <p className="text-ink-muted text-xs">{account.accountHolder}</p>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-ink-soft mt-2 text-sm">
            Ödeme adımı için sizinle iletişime geçeceğiz. Sipariş numaranızı hazır bulundurun.
          </p>
        )}
      </section>

      <div className="mt-8 flex flex-wrap gap-3">
        {accounts.length > 0 ? (
          <Link href={`/hesabim/${order.orderNumber}#odeme`} className="btn btn-primary">
            Havale yaptım, bildir
          </Link>
        ) : (
          <Link href={`/hesabim/${order.orderNumber}`} className="btn btn-primary">
            Siparişi görüntüle
          </Link>
        )}
        <Link href="/" className="btn btn-ghost">
          Ana sayfa
        </Link>
      </div>
    </div>
  );
}
