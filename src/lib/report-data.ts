import { prisma } from "@/lib/prisma";
import { toKurus } from "@/lib/money";
import {
  newVsReturning,
  summarizeFulfilment,
  summarizeProofs,
  summarizeQuotes,
  summarizeReminders,
  summarizeSales,
  type Period,
  type SaleRow,
} from "@/lib/reports";

/**
 * Rapor verisi — sorgular burada, hesaplar src/lib/reports.ts'te.
 *
 * Satırlar belleğe alınıp özetleniyor: bu ölçekte (ayda yüzlerce sipariş)
 * hem yeterince hızlı hem de kurallar tek yerde ve test edilebilir kalıyor.
 */

/** Satış: ödemesi alınmış, iptal edilmemiş, iade edilmemiş */
function salesWhere(range: { start: Date; end: Date }) {
  return {
    paidAt: { gte: range.start, lt: range.end },
    status: { not: "CANCELLED" as const },
    paymentStatus: { not: "REFUNDED" as const },
  };
}

export async function loadSales(range: {
  start: Date;
  end: Date;
}): Promise<SaleRow[]> {
  const orders = await prisma.order.findMany({
    where: salesWhere(range),
    orderBy: { paidAt: "asc" },
    select: {
      id: true,
      orderNumber: true,
      paidAt: true,
      grandTotal: true,
      taxAmount: true,
      paymentMethod: true,
      userId: true,
      contactName: true,
      contactEmail: true,
      quote: { select: { id: true } },
      user: {
        select: {
          name: true,
          accountType: true,
          company: { select: { companyName: true } },
        },
      },
      items: {
        select: {
          productId: true,
          productName: true,
          quantity: true,
          lineTotal: true,
        },
      },
    },
  });

  return orders.map((order) => ({
    id: order.id,
    orderNumber: order.orderNumber,
    paidAt: order.paidAt!,
    grandTotal: order.grandTotal,
    taxAmount: order.taxAmount,
    paymentMethod: order.paymentMethod,
    userId: order.userId,
    accountType: order.user?.accountType ?? null,
    customerName:
      (order.user?.accountType === "CORPORATE"
        ? order.user.company?.companyName
        : null) ??
      order.user?.name ??
      order.contactName ??
      order.contactEmail ??
      order.orderNumber,
    fromQuote: Boolean(order.quote),
    items: order.items,
  }));
}

export async function loadReport(period: Period) {
  const [
    sales,
    previousSales,
    pending,
    cancelled,
    created,
    quotes,
    delivered,
    proofOrders,
    reminders,
  ] = await Promise.all([
    loadSales(period),
    prisma.order.aggregate({
      where: salesWhere(period.previous),
      _sum: { grandTotal: true },
      _count: true,
    }),
    // Dönemde verilmiş, ödemesi hâlâ beklenen siparişler
    prisma.order.aggregate({
      where: {
        createdAt: { gte: period.start, lt: period.end },
        status: "AWAITING_PAYMENT",
      },
      _sum: { grandTotal: true },
      _count: true,
    }),
    prisma.order.aggregate({
      where: {
        createdAt: { gte: period.start, lt: period.end },
        status: "CANCELLED",
      },
      _sum: { grandTotal: true },
      _count: true,
    }),
    prisma.order.count({
      where: {
        createdAt: { gte: period.start, lt: period.end },
        status: { not: "DRAFT" },
      },
    }),
    prisma.quoteRequest.findMany({
      where: { createdAt: { gte: period.start, lt: period.end } },
      select: { status: true, orderId: true },
    }),
    prisma.order.findMany({
      where: { deliveredAt: { gte: period.start, lt: period.end } },
      select: {
        paidAt: true,
        deliveredAt: true,
        promisedAt: true,
        shipments: { orderBy: { shippedAt: "asc" }, take: 1, select: { shippedAt: true } },
      },
    }),
    // Dönemde onay verilen siparişlerin durum geçmişi
    prisma.order.findMany({
      where: {
        events: {
          some: {
            status: "PROOF_APPROVED",
            createdAt: { gte: period.start, lt: period.end },
          },
        },
      },
      select: {
        events: {
          orderBy: { createdAt: "asc" },
          select: { status: true, createdAt: true },
        },
      },
    }),
    // Dönemde gönderilen sepet hatırlatmaları ve sonuçları
    prisma.cartReminder.findMany({
      where: { sentAt: { gte: period.start, lt: period.end } },
      select: {
        delivered: true,
        cartTotal: true,
        clickedAt: true,
        order: { select: { grandTotal: true, paidAt: true, status: true } },
      },
    }),
  ]);

  const summary = summarizeSales(sales, period);

  // Dönemde alan üyelerin ilk ödemeli siparişi — yeni / tekrar eden müşteri
  const buyerIds = [
    ...new Set(sales.map((sale) => sale.userId).filter(Boolean)),
  ] as string[];
  const firsts = buyerIds.length
    ? await prisma.order.groupBy({
        by: ["userId"],
        where: {
          userId: { in: buyerIds },
          paidAt: { not: null },
          status: { not: "CANCELLED" },
          paymentStatus: { not: "REFUNDED" },
        },
        _min: { paidAt: true },
      })
    : [];
  const firstPaidAt = new Map(
    firsts
      .filter((row) => row.userId && row._min.paidAt)
      .map((row) => [row.userId!, row._min.paidAt!]),
  );

  return {
    period,
    sales: summary,
    sold: sales,
    previous: {
      orders: previousSales._count,
      gross: toKurus(previousSales._sum.grandTotal),
    },
    pending: {
      orders: pending._count,
      gross: toKurus(pending._sum.grandTotal),
    },
    cancelled: {
      orders: cancelled._count,
      gross: toKurus(cancelled._sum.grandTotal),
    },
    created,
    customers: newVsReturning(sales, firstPaidAt, period.start),
    quotes: summarizeQuotes(quotes),
    fulfilment: summarizeFulfilment(
      delivered.map((order) => ({
        paidAt: order.paidAt,
        deliveredAt: order.deliveredAt!,
        promisedAt: order.promisedAt,
        shippedAt: order.shipments[0]?.shippedAt ?? null,
      })),
    ),
    proofs: summarizeProofs(proofOrders),
    reminders: summarizeReminders(reminders),
  };
}

export type Report = Awaited<ReturnType<typeof loadReport>>;
