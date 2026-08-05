import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatLira } from "@/lib/money";
import { formatPrintSize } from "@/lib/measure";
import {
  CUSTOMER_TIMELINE,
  ORDER_STATUS_META,
  orderStatusBadgeClass,
} from "@/lib/order-status";
import { ReorderButton } from "../_components/reorder-button";

type SelectedOption = { optionLabel: string; valueLabel: string };
type AddressSnapshot = {
  recipient?: string;
  phone?: string;
  city?: string;
  district?: string;
  line?: string;
};

export default async function CustomerOrderPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const { orderNumber } = await params;

  const user = await getCurrentUser();
  if (!user) redirect(`/giris?devam=/hesabim/${orderNumber}`);

  const order = await prisma.order.findUnique({
    where: { orderNumber },
    include: {
      items: { include: { product: { select: { kind: true, slug: true } }, designUpload: true } },
      events: { where: { isPublic: true }, orderBy: { createdAt: "desc" } },
      shipments: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!order) notFound();
  if (order.userId !== user.id && user.role !== "ADMIN") notFound();

  const shipping = order.shippingSnapshot as AddressSnapshot | null;
  const isCancelled = order.status === "CANCELLED";
  const currentStep = CUSTOMER_TIMELINE.indexOf(order.status);

  return (
    <div className="space-y-4">
      <Link href="/hesabim" className="text-ink-muted text-sm hover:underline">
        ← Siparişlerim
      </Link>

      <div className="flex flex-wrap items-center gap-3">
        <h2 className="spec text-2xl font-bold">{order.orderNumber}</h2>
        <span className={`badge ${orderStatusBadgeClass(order.status)}`}>
          {ORDER_STATUS_META[order.status].label}
        </span>
        <span className="text-ink-muted spec text-sm">
          {order.createdAt.toLocaleDateString("tr-TR")}
        </span>
      </div>

      {ORDER_STATUS_META[order.status].hint && (
        <p className="text-ink-soft">{ORDER_STATUS_META[order.status].hint}</p>
      )}

      {!isCancelled && (
        <section className="panel px-5 py-5">
          <h3 className="text-lg">Sipariş durumu</h3>
          <ol className="mt-5 grid gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {CUSTOMER_TIMELINE.map((status, index) => {
              const reached = currentStep >= 0 && index <= currentStep;
              return (
                <li key={status}>
                  <span
                    className={`block h-1 rounded-full ${
                      reached ? "bg-sage-500" : "bg-line"
                    }`}
                  />
                  <span
                    className={`mt-2 block text-xs ${
                      reached ? "text-ink font-medium" : "text-ink-muted"
                    }`}
                  >
                    {ORDER_STATUS_META[status].label}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      <section className="panel overflow-hidden">
        <h3 className="border-line border-b px-5 py-3.5 text-lg">Kalemler</h3>
        <div className="divide-line-soft divide-y">
          {order.items.map((item) => {
            const options = (item.selectedOptions as unknown as SelectedOption[]) ?? [];
            return (
              <div key={item.id} className="px-5 py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <Link href={`/urun/${item.product.slug}`} className="font-medium hover:underline">
                    {item.productName}
                  </Link>
                  <span className="spec font-medium">{formatLira(item.lineTotal)}</span>
                </div>
                <p className="text-ink-muted spec mt-1 text-sm">
                  {item.quantity} adet × {formatLira(item.unitPrice)}
                  {item.printWidthMm &&
                    ` · ${formatPrintSize(item.product.kind, item.printWidthMm, item.printHeightMm)}`}
                </p>
                {options.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {options.map((option, index) => (
                      <span key={index} className="badge">
                        {option.optionLabel}: {option.valueLabel}
                      </span>
                    ))}
                  </div>
                )}
                {item.designUpload && (
                  <p className="text-ink-muted mt-2 text-sm">
                    Tasarım: {item.designUpload.originalName}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <dl className="border-line bg-paper-sunken/40 space-y-1.5 border-t px-5 py-4 text-sm">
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
          <div className="border-line flex justify-between border-t pt-1.5 font-semibold">
            <dt>Toplam</dt>
            <dd className="spec">{formatLira(order.grandTotal)}</dd>
          </div>
        </dl>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        {shipping && (
          <section className="panel px-5 py-5">
            <h3 className="text-lg">Teslimat adresi</h3>
            <p className="text-ink-soft mt-2 text-sm">
              {shipping.recipient}
              <br />
              {shipping.line}
              <br />
              {shipping.district}/{shipping.city}
              <br />
              <span className="spec">{shipping.phone}</span>
            </p>
          </section>
        )}

        {order.shipments.length > 0 && (
          <section className="panel px-5 py-5">
            <h3 className="text-lg">Kargo</h3>
            {order.shipments.map((shipment) => (
              <p key={shipment.id} className="text-ink-soft mt-2 text-sm">
                {shipment.carrier}
                {shipment.trackingNumber && (
                  <>
                    {" · "}
                    <span className="spec">{shipment.trackingNumber}</span>
                  </>
                )}
                {shipment.trackingUrl && (
                  <>
                    {" "}
                    <a
                      href={shipment.trackingUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-flame-600 underline"
                    >
                      Takip et
                    </a>
                  </>
                )}
              </p>
            ))}
          </section>
        )}
      </div>

      {order.events.length > 0 && (
        <section className="panel overflow-hidden">
          <h3 className="border-line border-b px-5 py-3.5 text-lg">Geçmiş</h3>
          <ol className="divide-line-soft divide-y">
            {order.events.map((event) => (
              <li key={event.id} className="px-5 py-3">
                <div className="flex items-center justify-between gap-3">
                  <span className={`badge ${orderStatusBadgeClass(event.status)}`}>
                    {ORDER_STATUS_META[event.status].label}
                  </span>
                  <span className="text-ink-muted spec text-xs">
                    {event.createdAt.toLocaleString("tr-TR")}
                  </span>
                </div>
                {event.note && <p className="text-ink-soft mt-1.5 text-sm">{event.note}</p>}
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="flex justify-end">
        <ReorderButton orderId={order.id} />
      </div>
    </div>
  );
}
