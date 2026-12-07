import Link from "next/link";

import { prisma } from "@/lib/prisma";
import { QUOTE_STATUS_LABEL } from "@/lib/order-status";
import type { QuoteStatus } from "@/generated/prisma/enums";
import { QuoteCard } from "./_components/quote-card";

export const metadata = { title: "Teklif Talepleri" };

const FILTERS: Array<{ value: QuoteStatus | ""; label: string }> = [
  { value: "", label: "Açık" },
  { value: "NEW", label: QUOTE_STATUS_LABEL.NEW },
  { value: "CONTACTED", label: QUOTE_STATUS_LABEL.CONTACTED },
  { value: "QUOTED", label: QUOTE_STATUS_LABEL.QUOTED },
  { value: "WON", label: QUOTE_STATUS_LABEL.WON },
  { value: "LOST", label: QUOTE_STATUS_LABEL.LOST },
];

/** Varsayılan görünüm: sonuçlanmamış talepler */
const OPEN_STATUSES: QuoteStatus[] = ["NEW", "CONTACTED", "QUOTED"];

export default async function QuotesPage({
  searchParams,
}: {
  searchParams: Promise<{ durum?: string; ara?: string }>;
}) {
  const params = await searchParams;
  const status = FILTERS.some((filter) => filter.value && filter.value === params.durum)
    ? (params.durum as QuoteStatus)
    : null;
  const query = params.ara?.trim();

  const [quotes, counts] = await Promise.all([
    prisma.quoteRequest.findMany({
      where: {
        status: status ?? { in: OPEN_STATUSES },
        ...(query
          ? {
              OR: [
                { name: { contains: query, mode: "insensitive" as const } },
                { companyName: { contains: query, mode: "insensitive" as const } },
                { email: { contains: query, mode: "insensitive" as const } },
                { phone: { contains: query } },
              ],
            }
          : {}),
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 200,
      include: { order: { select: { id: true, orderNumber: true } } },
    }),
    prisma.quoteRequest.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);

  const countOf = (value: QuoteStatus | "") =>
    counts
      .filter((row) => (value ? row.status === value : OPEN_STATUSES.includes(row.status)))
      .reduce((sum, row) => sum + row._count._all, 0);

  // Talep eden kişi sitede kayıtlıysa sipariş geçmişi kartta görünsün
  const customers = await prisma.user.findMany({
    where: { email: { in: [...new Set(quotes.map((quote) => quote.email.toLowerCase()))] } },
    select: { email: true, _count: { select: { orders: true } } },
  });
  const customerByEmail = new Map(customers.map((customer) => [customer.email, customer]));

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Teklif Talepleri</h1>
        <p className="text-ink-muted mt-1 text-sm">
          Fiyat kademesi teklife yönlendirilen adetler ve özel işler buraya düşer. Teklif kabul
          edilirse müşteriye Müşteriler ekranından özel indirim tanımlayıp siparişi kendisinin
          vermesini sağlayabilirsiniz.
        </p>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="flex flex-wrap gap-1.5">
          {FILTERS.map((filter) => {
            const active = (status ?? "") === filter.value;
            const href = filter.value ? `?durum=${filter.value}` : "?";
            return (
              <Link
                key={filter.value || "acik"}
                href={
                  query ? `${href}${filter.value ? "&" : ""}ara=${encodeURIComponent(query)}` : href
                }
                className={`badge ${active ? "border-ink bg-ink text-paper" : ""}`}
              >
                {filter.label} <span className="spec opacity-70">{countOf(filter.value)}</span>
              </Link>
            );
          })}
        </nav>
        <form className="flex gap-2">
          {status && <input type="hidden" name="durum" value={status} />}
          <input
            name="ara"
            defaultValue={query}
            className="field w-56 py-2 text-sm"
            placeholder="Ad, firma, e-posta, telefon"
          />
          <button type="submit" className="btn btn-ghost px-3 py-2 text-sm">
            Ara
          </button>
        </form>
      </div>

      {quotes.length === 0 ? (
        <div className="panel px-4 py-12 text-center">
          <p className="text-ink-muted text-sm">Bu görünümde teklif talebi yok.</p>
        </div>
      ) : (
        <div className="grid items-start gap-3 md:grid-cols-2">
          {quotes.map((quote) => {
            const customer = customerByEmail.get(quote.email.toLowerCase());
            return (
              <QuoteCard
                key={`${quote.id}-${quote.updatedAt.getTime()}`}
                quote={{
                  id: quote.id,
                  name: quote.name,
                  companyName: quote.companyName,
                  email: quote.email,
                  phone: quote.phone,
                  quantity: quote.quantity,
                  message: quote.message,
                  status: quote.status,
                  adminNote: quote.adminNote,
                  createdAt: quote.createdAt.toLocaleString("tr-TR"),
                  customer: customer ? { orders: customer._count.orders } : null,
                  order: quote.order,
                }}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
