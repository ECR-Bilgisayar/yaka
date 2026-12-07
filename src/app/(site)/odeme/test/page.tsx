import { notFound } from "next/navigation";

import { prisma } from "@/lib/prisma";
import { formatLira, toKurus } from "@/lib/money";
import { cardProvider } from "@/lib/payments/service";
import { testCallbackFields } from "@/lib/payments/test-provider";

export const metadata = { title: "Test ödemesi", robots: { index: false } };

/**
 * Test sağlayıcısının "banka sayfası" — yalnızca PAYMENT_PROVIDER=test iken
 * ve üretim dışında açılır. Gerçek ödemede bu adımda bankanın 3D sayfası olur.
 */
export default async function TestPaymentPage({
  searchParams,
}: {
  searchParams: Promise<{ p?: string }>;
}) {
  if ((await cardProvider())?.id !== "test") notFound();

  const { p: paymentId } = await searchParams;
  const payment = paymentId
    ? await prisma.payment.findUnique({
        where: { id: paymentId },
        select: {
          id: true,
          status: true,
          amount: true,
          providerRef: true,
          order: { select: { orderNumber: true } },
        },
      })
    : null;
  if (!payment || payment.providerRef !== "test") notFound();

  const amount = toKurus(payment.amount);
  const outcomes = [
    { outcome: "paid" as const, label: "Ödemeyi onayla", className: "btn btn-primary" },
    { outcome: "failed" as const, label: "Reddet", className: "btn btn-ghost" },
  ];

  return (
    <div className="shell max-w-lg py-16">
      <p className="eyebrow">Test ödemesi — gerçek para çekilmez</p>
      <h1 className="display-lg mt-4">{formatLira(payment.amount)}</h1>
      <p className="text-ink-soft mt-2">Sipariş {payment.order.orderNumber}</p>
      {payment.status !== "PENDING" ? (
        <p className="text-ink-muted mt-6 text-sm">Bu ödeme zaten sonuçlandı.</p>
      ) : (
        <div className="mt-8 flex gap-3">
          {outcomes.map(({ outcome, label, className }) => (
            <form key={outcome} method="post" action="/api/odeme/test">
              {Object.entries(testCallbackFields(payment.id, outcome, amount)).map(
                ([name, value]) => (
                  <input key={name} type="hidden" name={name} value={value} />
                ),
              )}
              <button type="submit" className={className}>
                {label}
              </button>
            </form>
          ))}
        </div>
      )}
    </div>
  );
}
