import { requireAdmin } from "@/lib/auth";
import { loadSales } from "@/lib/report-data";
import { toKurus, toLira } from "@/lib/money";
import {
  PAYMENT_METHOD_LABEL,
  resolvePeriod,
  toCsv,
  trDate,
} from "@/lib/reports";

/** Rapor dönemindeki satışlar, sipariş başına bir satır — muhasebe/Excel için */
export async function GET(request: Request) {
  const admin = await requireAdmin();
  if (!admin) return new Response("Yetkisiz", { status: 403 });

  const params = Object.fromEntries(new URL(request.url).searchParams);
  const period = resolvePeriod(params);
  const sales = await loadSales(period);

  const typeLabel = { CORPORATE: "Kurumsal", INDIVIDUAL: "Bireysel" } as const;
  const csv = toCsv([
    [
      "Sipariş no",
      "Ödeme tarihi",
      "Müşteri",
      "Müşteri tipi",
      "Ödeme yöntemi",
      "Kaynak",
      "Adet",
      "KDV hariç",
      "KDV",
      "KDV dahil",
    ],
    ...sales.map((sale) => {
      const gross = toKurus(sale.grandTotal);
      const tax = toKurus(sale.taxAmount);
      const { y, m, d } = trDate(sale.paidAt);
      return [
        sale.orderNumber,
        `${String(d).padStart(2, "0")}.${String(m).padStart(2, "0")}.${y}`,
        sale.customerName,
        sale.accountType ? typeLabel[sale.accountType] : "Üyeliksiz",
        PAYMENT_METHOD_LABEL[sale.paymentMethod],
        sale.fromQuote ? "Teklif" : "Site",
        sale.items.reduce((sum, item) => sum + item.quantity, 0),
        toLira(gross - tax),
        toLira(tax),
        toLira(gross),
      ];
    }),
  ]);

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="satislar-${period.from}_${period.to}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
