import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatLira } from "@/lib/money";
import { formatPrintSize } from "@/lib/measure";
import {
  CUSTOMER_TIMELINE,
  ORDER_STATUS_META,
  PROOF_STATUS_LABEL,
  orderStatusBadgeClass,
} from "@/lib/order-status";
import { formatIban, TRANSFER_STATUS_META } from "@/lib/bank";
import { canDeclareTransfer, isPastDeadline } from "@/lib/order-workflow";
import { cardProvider } from "@/lib/payments/service";
import { loadSettings, readBoolean, readNumber } from "@/lib/settings";
import { CardPayment } from "./_components/card-payment";
import { isPreviewableType } from "@/lib/storage-constants";
import { ReorderButton } from "../_components/reorder-button";
import { TransferForm } from "./_components/transfer-form";
import { ProofReview } from "./_components/proof-review";
import { OrderConfirmation } from "./_components/order-confirmation";
import { requiresBillingInfo, requiresTermsAcceptance } from "@/lib/order-requirements";
import { currentTerms } from "@/lib/terms";

type SelectedOption = { optionLabel: string; valueLabel: string };
type AddressSnapshot = {
  recipient?: string;
  phone?: string;
  city?: string;
  district?: string;
  line?: string;
};

const PAYMENT_RESULT = {
  basarili: {
    tone: "ok",
    text: "Ödemeniz alındı, teşekkür ederiz. Onay görselinizi hazırlıyoruz.",
  },
  basarisiz: {
    tone: "error",
    text: "Ödeme tamamlanamadı; kartınızdan çekim yapılmadı. Tekrar deneyebilir ya da havale ile ödeyebilirsiniz.",
  },
  inceleme: {
    tone: "warn",
    text: "Ödemeniz alındı; siparişinizi kontrol edip kısa süre içinde onaylayacağız.",
  },
} as const;

export default async function CustomerOrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ orderNumber: string }>;
  searchParams: Promise<{ odeme?: string }>;
}) {
  const { orderNumber } = await params;
  const paymentResult =
    PAYMENT_RESULT[(await searchParams).odeme as keyof typeof PAYMENT_RESULT] ?? null;

  const user = await getCurrentUser();
  if (!user) redirect(`/giris?devam=/hesabim/${orderNumber}`);

  const order = await prisma.order.findUnique({
    where: { orderNumber },
    include: {
      items: { include: { product: { select: { kind: true, slug: true } }, designUpload: true } },
      events: { where: { isPublic: true }, orderBy: { createdAt: "desc" } },
      shipments: { orderBy: { createdAt: "desc" } },
      invoices: {
        orderBy: { issuedAt: "asc" },
        select: {
          id: true,
          number: true,
          issuedAt: true,
          note: true,
          upload: { select: { url: true } },
        },
      },
      proofs: {
        orderBy: { version: "desc" },
        include: { upload: { select: { url: true, mimeType: true, originalName: true } } },
      },
      transferNote: { orderBy: { createdAt: "desc" } },
      user: {
        select: {
          name: true,
          phone: true,
          accountType: true,
          company: {
            select: { companyName: true, taxOffice: true, taxNumber: true, isEInvoice: true },
          },
        },
      },
      quote: { select: { id: true } },
      payments: { where: { status: "PAID" }, select: { id: true } },
    },
  });

  if (!order) notFound();
  if (order.userId !== user.id && user.role !== "ADMIN") notFound();

  const shipping = order.shippingSnapshot as AddressSnapshot | null;
  const isCancelled = order.status === "CANCELLED";
  const currentStep = CUSTOMER_TIMELINE.indexOf(order.status);

  const latestProof = order.proofs[0] ?? null;
  // Panel › Tasarım hizmetinde dahil revizyon: yalnızca tasarım hizmeti
  // (SERVICE) içeren siparişlerde gösterilir
  const includedRevisions = order.items.some((item) => item.product.kind === "SERVICE")
    ? readNumber(await loadSettings(["included_revisions"]), "included_revisions")
    : null;
  const revisionAllowance =
    includedRevisions !== null
      ? {
          included: includedRevisions,
          used: order.proofs.filter((proof) => proof.status === "REVISION_REQUESTED").length,
        }
      : null;
  const awaitingProofAnswer =
    order.status === "PROOF_SENT" && latestProof !== null && latestProof.status === "SENT";
  const olderProofs = awaitingProofAnswer ? order.proofs.slice(1) : order.proofs;

  // Tekliften açılan siparişte sözleşme onayı gelmeden ödeme ve baskı onayı yok
  // Kurumsal hesapta tekliften açılan siparişte fatura bilgileri de istenir
  const needsTerms = requiresTermsAcceptance(order);
  const needsBilling = requiresBillingInfo(order);
  const needsConfirmation = needsTerms || needsBilling;
  const terms = needsTerms ? await currentTerms() : null;
  // Alınmış ama henüz siparişe işlenmemiş ödeme varsa (yönetici kontrolü)
  // ikinci ödeme yolu açılmaz
  const paymentUnderReview = order.status === "AWAITING_PAYMENT" && order.payments.length > 0;
  const canPay = canDeclareTransfer(order) && !needsConfirmation && !paymentUnderReview;
  // Kartla ödeme yalnızca sağlayıcı hazırsa (PAYMENT_PROVIDER, bkz. lib/payments)
  const card = canPay ? await cardProvider() : null;

  // Fatura formu, bilinenlerle dolu gelir: firma profili + siparişteki adres
  const knownAddress = (order.billingSnapshot ?? order.shippingSnapshot) as Record<
    string,
    string | undefined
  > | null;
  const billingDefaults = {
    // Tekliften açılan siparişte firma adı adresin başlığında duruyor
    companyName:
      order.user?.company?.companyName ??
      knownAddress?.companyName ??
      (knownAddress?.title && !/adresi$/i.test(knownAddress.title) ? knownAddress.title : ""),
    taxOffice: order.user?.company?.taxOffice ?? "",
    taxNumber: order.user?.company?.taxNumber ?? "",
    isEInvoice: order.user?.company?.isEInvoice ?? false,
    recipient: knownAddress?.recipient ?? order.user?.name ?? "",
    phone: knownAddress?.phone ?? order.user?.phone ?? "",
    city: knownAddress?.city ?? "",
    district: knownAddress?.district ?? "",
    line: knownAddress?.line ?? "",
    postCode: knownAddress?.postCode ?? "",
  };
  const pendingNotice = order.transferNote.find((notice) => notice.status === "DECLARED");
  const accounts = canPay
    ? await prisma.bankAccount.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
      })
    : [];
  // Havale: hesap tanımlıysa ya da sipariş havaleyle açıldıysa
  // Panel › Havale/EFT ile ödeme açık; kapalıysa yalnızca kart (varsa)
  const bankTransferEnabled = readBoolean(
    await loadSettings(["bank_transfer_enabled"]),
    "bank_transfer_enabled",
    true,
  );
  const showTransfer =
    canPay &&
    (bankTransferEnabled || !card) &&
    (accounts.length > 0 || order.paymentMethod === "BANK_TRANSFER");
  const showPayment = canPay && (Boolean(card) || showTransfer);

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
        {order.termsAcceptedAt && (
          <a
            href={`/hesabim/${order.orderNumber}/sozlesme`}
            target="_blank"
            rel="noopener"
            className="text-ink-soft ml-auto text-sm underline"
          >
            Onayladığım sözleşme
          </a>
        )}
      </div>

      {ORDER_STATUS_META[order.status].hint && (
        <p className="text-ink-soft">{ORDER_STATUS_META[order.status].hint}</p>
      )}

      {paymentResult && (
        <p
          role="status"
          className={`rounded-[6px] border px-4 py-3 text-sm ${
            paymentResult.tone === "ok"
              ? "border-sage-500/30 bg-sage-50 text-ink"
              : paymentResult.tone === "error"
                ? "border-flame-100 bg-flame-50 text-flame-700"
                : "border-amber-line/30 text-ink-soft bg-[#fbf3e3]"
          }`}
        >
          {paymentResult.text}
        </p>
      )}

      {paymentUnderReview && !paymentResult && (
        <p className="border-amber-line/30 text-ink-soft rounded-[6px] border bg-[#fbf3e3] px-4 py-3 text-sm">
          {PAYMENT_RESULT.inceleme.text}
        </p>
      )}

      {needsConfirmation && (
        <OrderConfirmation
          orderNumber={order.orderNumber}
          termsHref={terms?.href ?? null}
          needsTerms={needsTerms}
          needsBilling={needsBilling}
          defaults={billingDefaults}
        />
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
                    className={`block h-1 rounded-full ${reached ? "bg-sage-500" : "bg-line"}`}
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
          {order.promisedAt && ["PROOF_APPROVED", "IN_PRODUCTION"].includes(order.status) && (
            <p className="text-ink-soft mt-4 text-sm">
              Tahmini kargoya veriliş:{" "}
              <span className="text-ink font-medium">
                {order.promisedAt.toLocaleDateString("tr-TR", {
                  timeZone: "Europe/Istanbul",
                  day: "numeric",
                  month: "long",
                  weekday: "long",
                })}
              </span>
            </p>
          )}
        </section>
      )}

      {awaitingProofAnswer && latestProof && (
        <section className="panel border-flame-500/40 scroll-mt-24 px-5 py-5" id="onay">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-lg">Baskı öncesi onayınız bekleniyor</h3>
            <span className="text-ink-muted spec text-sm">
              {latestProof.version}. sürüm
              {latestProof.expiresAt &&
                !isPastDeadline(latestProof.expiresAt) &&
                ` · son gün ${latestProof.expiresAt.toLocaleDateString("tr-TR")}`}
            </span>
          </div>
          {latestProof.expiresAt && isPastDeadline(latestProof.expiresAt) && (
            <p className="border-amber-line/30 text-ink-soft mt-3 rounded-[6px] border bg-[#fbf3e3] px-3 py-2 text-sm">
              Onay süresi {latestProof.expiresAt.toLocaleDateString("tr-TR")} tarihinde doldu.
              Onayınız olmadan üretime başlayamıyoruz; onay geciktikçe teslim tarihi de ileri kayar.
            </p>
          )}
          <p className="text-ink-soft mt-1 text-sm">
            Tasarımınızı baskı ölçülerine yerleştirdik. Basılacak hali aşağıdaki gibidir.
          </p>
          {latestProof.adminNote && (
            <p className="bg-paper-sunken text-ink-soft mt-3 rounded-[6px] px-3 py-2 text-sm whitespace-pre-line">
              {latestProof.adminNote}
            </p>
          )}

          <div className="border-line bg-paper-sunken/50 mt-4 overflow-hidden rounded-[6px] border">
            {isPreviewableType(latestProof.upload.mimeType) ? (
              <a href={latestProof.upload.url} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element -- yetkili dosya rotası, optimize edilmez */}
                <img
                  src={latestProof.upload.url}
                  alt={`${order.orderNumber} onay görseli, ${latestProof.version}. sürüm`}
                  className="mx-auto max-h-[520px] w-auto"
                />
              </a>
            ) : (
              <div className="px-4 py-8 text-center">
                <p className="text-ink-soft text-sm">{latestProof.upload.originalName}</p>
                <a
                  href={latestProof.upload.url}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-ghost mt-3"
                >
                  Görseli aç
                </a>
              </div>
            )}
          </div>

          {needsConfirmation ? (
            <p className="text-ink-muted mt-4 text-sm">
              Görseli onaylamak için önce yukarıdaki onay adımını tamamlayın.
            </p>
          ) : (
            <>
              {revisionAllowance && (
                <p className="text-ink-muted mt-4 text-sm">
                  Tasarım hizmetinde {revisionAllowance.included} revizyon dahildir; kullanılan:{" "}
                  {revisionAllowance.used}.
                  {revisionAllowance.used >= revisionAllowance.included &&
                    " Ek değişiklikler ücretlendirilebilir; ayrıntı için bize yazın."}
                </p>
              )}
              <ProofReview orderNumber={order.orderNumber} proofId={latestProof.id} />
            </>
          )}
        </section>
      )}

      {showPayment && (
        <section className="panel scroll-mt-24 px-5 py-5" id="odeme">
          <h3 className="text-lg">Ödeme</h3>
          {card && !pendingNotice && (
            <div className="mt-3">
              <CardPayment
                orderNumber={order.orderNumber}
                amountLabel={formatLira(order.grandTotal)}
                providerLabel={card.label}
              />
              {showTransfer && (
                <p className="text-ink-muted mt-4 text-sm">ya da havale / EFT ile ödeyin:</p>
              )}
            </div>
          )}
          {showTransfer && accounts.length > 0 && (
            <>
              <p className="text-ink-soft mt-1 text-sm">
                Aşağıdaki hesaplardan birine{" "}
                <span className="spec text-ink font-medium">{formatLira(order.grandTotal)}</span>{" "}
                havale/EFT yapın; açıklamaya{" "}
                <span className="spec text-ink">{order.orderNumber}</span> yazın.
              </p>
              <ul className="divide-line-soft mt-3 divide-y text-sm">
                {accounts.map((account) => (
                  <li key={account.id} className="py-2.5">
                    <span className="font-medium">{account.bankName}</span>
                    <span className="text-ink-muted"> · {account.accountHolder}</span>
                    <p className="spec text-ink-soft">{formatIban(account.iban)}</p>
                  </li>
                ))}
              </ul>
            </>
          )}

          {!showTransfer ? null : pendingNotice ? (
            <p className="border-amber-line/30 text-ink-soft mt-4 rounded-[6px] border bg-[#fbf3e3] px-3 py-2.5 text-sm">
              {pendingNotice.transferDate.toLocaleDateString("tr-TR")} tarihli{" "}
              <span className="spec">{formatLira(pendingNotice.amount)}</span> havale bildiriminizi
              aldık. Hesabımıza geçtiğinde ödemenizi onaylayıp size e-posta göndereceğiz.
            </p>
          ) : (
            <>
              <p className="text-ink mt-5 text-sm font-medium">
                Havaleyi yaptınız mı? Bize bildirin.
              </p>
              <TransferForm
                orderNumber={order.orderNumber}
                grandTotal={Number(order.grandTotal)}
                defaultSender={order.user?.company?.companyName ?? order.user?.name ?? ""}
              />
            </>
          )}
        </section>
      )}

      {order.transferNote.some((notice) => notice.status !== "DECLARED") && (
        <section className="panel px-5 py-4">
          <h3 className="text-base font-semibold">Havale bildirimleriniz</h3>
          <ul className="divide-line-soft mt-2 divide-y text-sm">
            {order.transferNote
              .filter((notice) => notice.status !== "DECLARED")
              .map((notice) => (
                <li key={notice.id} className="py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {notice.transferDate.toLocaleDateString("tr-TR")} ·{" "}
                      <span className="spec">{formatLira(notice.amount)}</span> · {notice.bankName}
                    </span>
                    <span className={`badge ${TRANSFER_STATUS_META[notice.status].tone}`}>
                      {TRANSFER_STATUS_META[notice.status].label}
                    </span>
                  </div>
                  {notice.status === "REJECTED" && notice.adminNote && (
                    <p className="text-ink-muted mt-1 text-xs">{notice.adminNote}</p>
                  )}
                </li>
              ))}
          </ul>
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

        {order.invoices.length > 0 && (
          <section className="panel scroll-mt-24 px-5 py-5" id="faturalar">
            <h3 className="text-lg">{order.invoices.length > 1 ? "Faturalar" : "Fatura"}</h3>
            <ul className="mt-2 space-y-1.5 text-sm">
              {order.invoices.map((invoice) => (
                <li
                  key={invoice.id}
                  className="flex flex-wrap items-baseline justify-between gap-2"
                >
                  <span className="text-ink-soft">
                    <span className="spec">{invoice.number}</span>
                    {" · "}
                    {invoice.issuedAt.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" })}
                    {invoice.note && ` · ${invoice.note}`}
                  </span>
                  <a
                    href={invoice.upload.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-flame-600 underline"
                  >
                    İndir
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {olderProofs.length > 0 && (
        <section className="panel overflow-hidden">
          <h3 className="border-line border-b px-5 py-3.5 text-lg">Onay görselleri</h3>
          <ul className="divide-line-soft divide-y">
            {olderProofs.map((proof) => (
              <li
                key={proof.id}
                className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm"
              >
                <div>
                  <span className="font-medium">{proof.version}. sürüm</span>
                  <span className="text-ink-muted spec">
                    {" "}
                    · {proof.sentAt.toLocaleDateString("tr-TR")}
                  </span>
                  {proof.customerNote && (
                    <p className="text-ink-muted mt-0.5 text-xs">Talebiniz: {proof.customerNote}</p>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <span className="badge">{PROOF_STATUS_LABEL[proof.status]}</span>
                  <a
                    href={proof.upload.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-flame-600 hover:underline"
                  >
                    Aç
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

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
