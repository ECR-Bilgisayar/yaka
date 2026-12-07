import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { prisma } from "@/lib/prisma";
import { loadSettings, taxRate } from "@/lib/settings";
import { formatPrintSize } from "@/lib/measure";
import { ConvertForm, type ConvertProduct } from "./convert-form";

export const metadata = { title: "Teklifi siparişe çevir" };

export default async function ConvertQuotePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const quote = await prisma.quoteRequest.findUnique({
    where: { id },
    include: { order: { select: { id: true } } },
  });
  if (!quote) notFound();
  // Zaten çevrilmişse siparişe git
  if (quote.order) redirect(`/yonetim/siparisler/${quote.order.id}`);

  const [products, settings, rates, customer] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      include: {
        priceTiers: { orderBy: { minQuantity: "asc" } },
        options: {
          orderBy: { sortOrder: "asc" },
          include: {
            option: {
              include: { values: { where: { isActive: true }, orderBy: { sortOrder: "asc" } } },
            },
          },
        },
      },
    }),
    loadSettings(["tax_rate"]),
    prisma.shippingRate.findMany({ where: { isActive: true }, orderBy: { minSubtotal: "asc" } }),
    prisma.user.findUnique({
      where: { email: quote.email.toLowerCase() },
      select: {
        name: true,
        addresses: {
          where: { kind: "SHIPPING" },
          orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
          take: 1,
        },
      },
    }),
  ]);

  const data: ConvertProduct[] = products.map((product) => ({
    id: product.id,
    name: product.name,
    sizeLabel: formatPrintSize(product.kind, product.printWidthMm, product.printHeightMm),
    minQuantity: product.minQuantity,
    tiers: product.priceTiers.map((tier) => ({
      minQuantity: tier.minQuantity,
      maxQuantity: tier.maxQuantity,
      unitPrice: Number(tier.unitPrice),
      requiresQuote: tier.requiresQuote,
    })),
    options: product.options.map((link) => ({
      code: link.option.code,
      label: link.option.label,
      isRequired: link.isRequired,
      values: link.option.values.map((value) => ({
        code: value.code,
        label: value.label,
        unitPriceDelta: Number(value.unitPriceDelta),
        setupFee: Number(value.setupFee),
        isDefault: value.isDefault,
      })),
    })),
  }));

  const saved = customer?.addresses[0];

  return (
    <div className="space-y-6">
      <div>
        <Link href="/yonetim/teklifler" className="text-ink-muted text-sm hover:underline">
          ← Teklif talepleri
        </Link>
        <h1 className="mt-2 text-2xl font-bold">Teklifi siparişe çevir</h1>
      </div>

      <section className="panel grid gap-4 px-5 py-4 text-sm sm:grid-cols-[1fr_auto]">
        <div>
          <p className="font-medium">{quote.companyName ?? quote.name}</p>
          <p className="text-ink-soft">
            {quote.companyName && `${quote.name} · `}
            {quote.email} · <span className="spec">{quote.phone}</span>
            {quote.quantity && (
              <>
                {" · "}
                <span className="spec">{quote.quantity.toLocaleString("tr-TR")} adet</span>
              </>
            )}
          </p>
          {quote.message && (
            <p className="text-ink-muted mt-2 whitespace-pre-wrap">{quote.message}</p>
          )}
        </div>
        <div className="self-start">
          {customer ? (
            <span className="badge border-sage-500/25 bg-sage-50 text-sage-600">
              Kayıtlı müşteri — siparişi hesabına düşer
            </span>
          ) : (
            <span className="badge border-amber-line/30 text-amber-line bg-[#fbf3e3]">
              Kayıtlı değil — hesap açılıp şifre bağlantısı gönderilir
            </span>
          )}
        </div>
      </section>

      <ConvertForm
        quoteId={quote.id}
        products={data}
        defaultQuantity={quote.quantity}
        defaultNote={quote.message ?? ""}
        taxRate={taxRate(settings)}
        shippingRates={rates.map((rate) => ({
          minSubtotal: Number(rate.minSubtotal),
          maxSubtotal: rate.maxSubtotal === null ? null : Number(rate.maxSubtotal),
          fee: Number(rate.fee),
        }))}
        defaultAddress={
          saved
            ? {
                recipient: saved.recipient,
                phone: saved.phone,
                city: saved.city,
                district: saved.district,
                line: saved.line,
                postCode: saved.postCode ?? "",
              }
            : null
        }
        recipientName={quote.name}
        recipientPhone={quote.phone}
      />
    </div>
  );
}
