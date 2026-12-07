import Link from "next/link";
import { notFound } from "next/navigation";

import { prisma } from "@/lib/prisma";
import { formatLira } from "@/lib/money";
import { formatPrintSize } from "@/lib/measure";
import {
  ORDER_STATUS_META,
  PAYMENT_STATUS_LABEL,
  PROOF_STATUS_LABEL,
  orderStatusBadgeClass,
} from "@/lib/order-status";
import { PROOF_SENDABLE, SHIPPABLE, isPastDeadline } from "@/lib/order-workflow";
import { loadSettings, readBoolean, readText } from "@/lib/settings";
import { hasCorporateBilling } from "@/lib/order-requirements";
import { StatusControl } from "./_components/status-control";
import { AdminNoteBox } from "./_components/admin-note-box";
import { TransferPanel } from "./_components/transfer-panel";
import { ProofPanel } from "./_components/proof-panel";
import { ShipmentPanel } from "./_components/shipment-panel";
import { InvoicePanel } from "./_components/invoice-panel";
import { trToday } from "@/lib/reports";

type SelectedOption = {
  optionLabel: string;
  valueLabel: string;
};

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      user: { include: { company: true } },
      items: { include: { designUpload: true, product: true } },
      events: { orderBy: { createdAt: "desc" } },
      payments: { orderBy: { createdAt: "desc" } },
      proofs: { orderBy: { version: "desc" }, include: { upload: true } },
      shipments: { orderBy: { createdAt: "desc" } },
      transferNote: { orderBy: { createdAt: "desc" } },
      quote: { select: { id: true, createdAt: true } },
      invoices: { orderBy: { issuedAt: "asc" }, include: { upload: true } },
    },
  });

  if (!order) notFound();

  const settings = await loadSettings(["shipping_carrier", "proof_required"]);
  const latestProofId = order.proofs[0]?.id;
  const itemName = new Map(order.items.map((item) => [item.id, item.productName]));

  const shipping = order.shippingSnapshot as {
    recipient?: string;
    phone?: string;
    city?: string;
    district?: string;
    line?: string;
  } | null;

  const customerName =
    order.user?.company?.companyName ?? order.user?.name ?? order.contactName ?? "—";

  return (
    <div className="space-y-6">
      <div>
        <Link href="/yonetim/siparisler" className="text-ink-muted text-sm hover:underline">
          ← Siparişler
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="spec text-2xl font-bold">{order.orderNumber}</h1>
          <span className={`badge ${orderStatusBadgeClass(order.status)}`}>
            {ORDER_STATUS_META[order.status].label}
          </span>
          <span className="badge">
            {order.paymentMethod === "MOKA" ? "Kredi kartı" : "Havale/EFT"} ·{" "}
            {PAYMENT_STATUS_LABEL[order.paymentStatus]}
          </span>
        </div>
        <p className="text-ink-muted mt-1 text-sm">
          {customerName} · {order.createdAt.toLocaleString("tr-TR")}
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <section className="panel overflow-hidden">
            <h2 className="border-line border-b px-4 py-3 text-base font-semibold">
              Sipariş kalemleri
            </h2>
            <div className="divide-line-soft divide-y">
              {order.items.map((item) => {
                const options = (item.selectedOptions as unknown as SelectedOption[]) ?? [];
                return (
                  <div key={item.id} className="px-4 py-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="font-medium">{item.productName}</h3>
                      <span className="spec font-medium">{formatLira(item.lineTotal)}</span>
                    </div>
                    <p className="text-ink-muted spec mt-1 text-sm">
                      {item.quantity} adet × {formatLira(item.unitPrice)}
                      {Number(item.setupFee) > 0 && ` + ${formatLira(item.setupFee)} kalıp`}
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
                      <p className="mt-2 text-sm">
                        <span className="text-ink-muted">Tasarım: </span>
                        <a
                          href={item.designUpload.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-flame-600 font-medium hover:underline"
                        >
                          {item.designUpload.originalName} ↗
                        </a>
                        {item.designUpload.isValid === false && (
                          <span className="text-flame-600 ml-2 text-xs">
                            ölçü/çözünürlük uyarısı
                          </span>
                        )}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <dl className="border-line bg-paper-sunken/50 space-y-1.5 border-t px-4 py-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-ink-soft">Ara toplam</dt>
                <dd className="spec">{formatLira(order.subtotal)}</dd>
              </div>
              {Number(order.discountTotal) > 0 && (
                <div className="flex justify-between">
                  <dt className="text-ink-soft">İndirim</dt>
                  <dd className="spec text-sage-600">-{formatLira(order.discountTotal)}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-ink-soft">Kargo</dt>
                <dd className="spec">{formatLira(order.shippingCost)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-ink-soft">KDV (%{Number(order.taxRate)})</dt>
                <dd className="spec">{formatLira(order.taxAmount)}</dd>
              </div>
              <div className="border-line flex justify-between border-t pt-1.5 font-semibold">
                <dt>Genel toplam</dt>
                <dd className="spec">{formatLira(order.grandTotal)}</dd>
              </div>
            </dl>
          </section>

          <ProofPanel
            orderId={order.id}
            canSend={PROOF_SENDABLE.includes(order.status)}
            items={order.items.map((item) => ({ id: item.id, name: item.productName }))}
            proofs={order.proofs.map((proof) => ({
              id: proof.id,
              version: proof.version,
              statusLabel: PROOF_STATUS_LABEL[proof.status],
              isSuperseded: proof.status === "SENT" && proof.id !== latestProofId,
              remindedAt: proof.reminderSentAt
                ? `${proof.reminderCount}. hatırlatma ${proof.reminderSentAt.toLocaleDateString("tr-TR")}`
                : null,
              isOverdue:
                proof.status === "SENT" &&
                proof.id === latestProofId &&
                isPastDeadline(proof.expiresAt),
              sentAt: proof.sentAt.toLocaleString("tr-TR"),
              expiresAt: proof.expiresAt?.toLocaleDateString("tr-TR") ?? null,
              adminNote: proof.adminNote,
              customerNote: proof.customerNote,
              fileUrl: proof.upload.url,
              fileName: proof.upload.originalName,
              itemName: proof.orderItemId ? (itemName.get(proof.orderItemId) ?? null) : null,
            }))}
          />

          {order.transferNote.length > 0 && (
            <TransferPanel
              grandTotal={Number(order.grandTotal)}
              notices={order.transferNote.map((notice) => ({
                id: notice.id,
                senderName: notice.senderName,
                bankName: notice.bankName,
                amount: Number(notice.amount),
                amountLabel: formatLira(notice.amount),
                transferDate: notice.transferDate.toLocaleDateString("tr-TR"),
                receiptUrl: notice.receiptUrl,
                status: notice.status,
                adminNote: notice.adminNote,
              }))}
            />
          )}

          <section className="panel overflow-hidden">
            <h2 className="border-line border-b px-4 py-3 text-base font-semibold">
              Durum geçmişi
            </h2>
            {order.events.length === 0 ? (
              <p className="text-ink-muted px-4 py-6 text-sm">Henüz kayıt yok.</p>
            ) : (
              <ol className="divide-line-soft divide-y">
                {order.events.map((event) => (
                  <li key={event.id} className="px-4 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className={`badge ${orderStatusBadgeClass(event.status)}`}>
                        {ORDER_STATUS_META[event.status].label}
                      </span>
                      <span className="text-ink-muted spec text-xs">
                        {event.createdAt.toLocaleString("tr-TR")}
                      </span>
                    </div>
                    {event.note && <p className="text-ink-soft mt-1.5 text-sm">{event.note}</p>}
                    {!event.isPublic && (
                      <p className="text-ink-muted mt-1 text-xs">iç not — müşteri görmez</p>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          <StatusControl
            orderId={order.id}
            currentStatus={order.status}
            proofRequired={readBoolean(settings, "proof_required", true)}
          />

          <ShipmentPanel
            orderId={order.id}
            canShip={SHIPPABLE.includes(order.status)}
            isShipped={order.status === "SHIPPED"}
            defaultCarrier={readText(settings, "shipping_carrier") ?? ""}
            shipments={order.shipments.map((shipment) => ({
              id: shipment.id,
              carrier: shipment.carrier,
              trackingNumber: shipment.trackingNumber,
              trackingUrl: shipment.trackingUrl,
              shippedAt: shipment.shippedAt?.toLocaleString("tr-TR") ?? null,
            }))}
          />

          {order.payments.length > 0 && (
            <section className="panel px-4 py-4">
              <h2 className="mb-3 text-base font-semibold">Ödeme kayıtları</h2>
              <ul className="space-y-2 text-sm">
                {order.payments.map((payment) => (
                  <li key={payment.id} className="border-line-soft rounded-[6px] border px-3 py-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-medium">
                        {payment.method === "MOKA" ? "Kart" : "Havale/EFT"} ·{" "}
                        {PAYMENT_STATUS_LABEL[payment.status]}
                      </span>
                      <span className="spec">{formatLira(payment.amount)}</span>
                    </div>
                    <p className="text-ink-muted spec text-xs">
                      {(payment.paidAt ?? payment.createdAt).toLocaleString("tr-TR", {
                        timeZone: "Europe/Istanbul",
                      })}
                      {payment.providerTxnId && ` · ${payment.providerTxnId}`}
                    </p>
                    {payment.failureReason && (
                      <p className="text-flame-700 mt-1 text-xs">{payment.failureReason}</p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {order.status !== "DRAFT" && (
            <InvoicePanel
              orderId={order.id}
              today={trToday()}
              invoices={order.invoices.map((invoice) => ({
                id: invoice.id,
                number: invoice.number,
                issuedAt: invoice.issuedAt.toLocaleDateString("tr-TR", {
                  timeZone: "Europe/Istanbul",
                }),
                note: invoice.note,
                fileUrl: invoice.upload.url,
                fileName: invoice.upload.originalName,
                emailedAt:
                  invoice.emailedAt?.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" }) ??
                  null,
              }))}
            />
          )}

          <section className="panel px-4 py-4">
            <h2 className="mb-3 text-base font-semibold">Müşteri</h2>
            <dl className="space-y-2 text-sm">
              <div>
                <dt className="text-ink-muted text-xs">Ad / Firma</dt>
                <dd>{customerName}</dd>
              </div>
              <div>
                <dt className="text-ink-muted text-xs">E-posta</dt>
                <dd>{order.user?.email ?? order.contactEmail ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-ink-muted text-xs">Telefon</dt>
                <dd className="spec">{order.user?.phone ?? order.contactPhone ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-ink-muted text-xs">Mesafeli satış sözleşmesi</dt>
                <dd>
                  {order.termsAcceptedAt ? (
                    <span className="text-sage-600">
                      Onaylandı · {order.termsAcceptedAt.toLocaleString("tr-TR")}
                      <br />
                      <a
                        href={`/yonetim/siparisler/${order.id}/sozlesme`}
                        target="_blank"
                        rel="noopener"
                        className="text-flame-600 underline"
                      >
                        Onaylanan sözleşmeyi aç
                      </a>
                    </span>
                  ) : (
                    <span className="text-amber-line">
                      Müşteri onayı bekleniyor — havale bildirimi ve baskı onayı kapalı
                    </span>
                  )}
                </dd>
              </div>
              {order.quote && order.user?.accountType === "CORPORATE" && (
                <div>
                  <dt className="text-ink-muted text-xs">Fatura bilgileri (sipariş)</dt>
                  <dd>
                    {hasCorporateBilling(order.billingSnapshot) ? (
                      <span>
                        {order.billingSnapshot.companyName}
                        <br />
                        <span className="spec">
                          {order.billingSnapshot.taxOffice} / {order.billingSnapshot.taxNumber}
                        </span>
                        {order.billingSnapshot.isEInvoice && " · e-Fatura"}
                        <br />
                        <span className="text-ink-soft">
                          {order.billingSnapshot.line}, {order.billingSnapshot.district}/
                          {order.billingSnapshot.city}
                        </span>
                      </span>
                    ) : (
                      <span className="text-amber-line">
                        Müşteri fatura bilgilerini girmedi — havale bildirimi ve baskı onayı kapalı
                      </span>
                    )}
                  </dd>
                </div>
              )}
              {order.user?.company && (
                <div>
                  <dt className="text-ink-muted text-xs">Vergi</dt>
                  <dd className="spec">
                    {order.user.company.taxOffice} / {order.user.company.taxNumber}
                  </dd>
                </div>
              )}
            </dl>
          </section>

          <section className="panel px-4 py-4">
            <h2 className="mb-2 text-base font-semibold">Teslimat adresi</h2>
            {shipping?.line ? (
              <p className="text-ink-soft text-sm">
                {shipping.recipient}
                <br />
                {shipping.line}
                <br />
                {shipping.district}/{shipping.city}
                <br />
                <span className="spec">{shipping.phone}</span>
              </p>
            ) : (
              <p className="text-amber-line text-sm">
                Adres girilmemiş. Kargodan önce müşteriyle teyit edin.
              </p>
            )}
          </section>

          {order.quote && (
            <p className="text-ink-muted px-1 text-xs">
              Bu sipariş{" "}
              <Link href="/yonetim/teklifler?durum=WON" className="underline">
                {order.quote.createdAt.toLocaleDateString("tr-TR")} tarihli teklif talebinden
              </Link>{" "}
              oluşturuldu.
            </p>
          )}

          {order.customerNote && (
            <section className="panel px-4 py-4">
              <h2 className="mb-2 text-base font-semibold">Müşteri notu</h2>
              <p className="text-ink-soft text-sm whitespace-pre-wrap">{order.customerNote}</p>
            </section>
          )}

          <AdminNoteBox orderId={order.id} initialNote={order.adminNote ?? ""} />
        </aside>
      </div>
    </div>
  );
}
