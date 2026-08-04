import { prisma } from "@/lib/prisma";
import { QUOTE_STATUS_LABEL } from "@/lib/order-status";

export const metadata = { title: "Teklif Talepleri" };

export default async function QuotesPage() {
  const quotes = await prisma.quoteRequest.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 200,
  });

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Teklif Talepleri</h1>
        <p className="text-ink-muted mt-1 text-sm">
          Fiyat kademesi teklife yönlendirilen adetler ve özel işler buraya düşer.
        </p>
      </header>

      {quotes.length === 0 ? (
        <div className="panel px-4 py-12 text-center">
          <p className="text-ink-muted text-sm">Henüz teklif talebi yok.</p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {quotes.map((quote) => (
            <article key={quote.id} className="panel px-4 py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate font-medium">{quote.companyName ?? quote.name}</h2>
                  {quote.companyName && (
                    <p className="text-ink-muted truncate text-sm">{quote.name}</p>
                  )}
                </div>
                <span className="badge">{QUOTE_STATUS_LABEL[quote.status]}</span>
              </div>

              <dl className="mt-3 space-y-1 text-sm">
                <div className="flex gap-2">
                  <dt className="text-ink-muted w-16 shrink-0">E-posta</dt>
                  <dd className="truncate">{quote.email}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="text-ink-muted w-16 shrink-0">Telefon</dt>
                  <dd className="spec">{quote.phone}</dd>
                </div>
                {quote.quantity && (
                  <div className="flex gap-2">
                    <dt className="text-ink-muted w-16 shrink-0">Adet</dt>
                    <dd className="spec">{quote.quantity.toLocaleString("tr-TR")}</dd>
                  </div>
                )}
              </dl>

              {quote.message && (
                <p className="border-line-soft text-ink-soft mt-3 border-t pt-3 text-sm whitespace-pre-wrap">
                  {quote.message}
                </p>
              )}

              <p className="text-ink-muted spec mt-3 text-xs">
                {quote.createdAt.toLocaleString("tr-TR")}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
