import { prisma } from "@/lib/prisma";
import { formatLira } from "@/lib/money";
import { ORDER_STATUS_META } from "@/lib/order-status";
import { sendAdminMail, sendMail } from "@/lib/mail";
import type { OrderStatus } from "@/generated/prisma/enums";

/**
 * Sipariş ve teklif e-postaları.
 *
 * Hepsi server action'larda `after()` ile çağrılıyor: e-posta yanıt
 * gönderildikten sonra gider, SMTP yavaş ya da kapalıysa müşteri beklemez.
 * Fonksiyonlar kendi verilerini veritabanından okur, çağıran sadece kimliği verir.
 */

/** Müşteriye e-posta atılmayan durumlar — taslak iç kullanım */
const SILENT_STATUSES: OrderStatus[] = ["DRAFT"];

export async function notifyOrderPlaced(orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      user: { select: { name: true, email: true, company: { select: { companyName: true } } } },
      items: { select: { productName: true, quantity: true, lineTotal: true } },
    },
  });
  if (!order) return;

  const customerEmail = order.contactEmail ?? order.user?.email;
  const customerName = order.user?.name ?? order.contactName ?? "";
  const itemRows: Array<[string, string]> = order.items.map((item) => [
    `${item.productName} × ${item.quantity.toLocaleString("tr-TR")}`,
    formatLira(item.lineTotal),
  ]);
  const totalRows: Array<[string, string]> = [
    ...itemRows,
    ["Kargo", Number(order.shippingCost) > 0 ? formatLira(order.shippingCost) : "Ücretsiz"],
    [`KDV (%${Number(order.taxRate)})`, formatLira(order.taxAmount)],
    ["Genel toplam", formatLira(order.grandTotal)],
  ];

  if (customerEmail) {
    const paragraphs = [
      `Merhaba ${customerName},`,
      `${order.orderNumber} numaralı siparişinizi aldık. Teşekkür ederiz.`,
    ];

    if (order.paymentMethod === "BANK_TRANSFER") {
      const accounts = await prisma.bankAccount.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
        select: { bankName: true, accountHolder: true, iban: true },
      });
      if (accounts.length > 0) {
        paragraphs.push(
          `Ödemeyi aşağıdaki hesaplardan birine havale/EFT ile yapabilirsiniz. Açıklama alanına sipariş numaranızı (${order.orderNumber}) yazmanız yeterli.`,
          accounts
            .map((account) => `${account.bankName} — ${account.accountHolder}\n${account.iban}`)
            .join("\n\n"),
        );
      }
    } else {
      paragraphs.push("Ödeme için kısa süre içinde sizinle iletişime geçeceğiz.");
    }

    paragraphs.push(
      "Ödemeniz bize ulaştığında baskı öncesi onay görselinizi hazırlayıp gönderiyoruz; onayınız olmadan üretime başlamıyoruz.",
    );

    await sendMail({
      to: customerEmail,
      subject: `Siparişiniz alındı — ${order.orderNumber}`,
      paragraphs,
      rows: totalRows,
      action: { label: "Siparişi görüntüle", href: `/hesabim/${order.orderNumber}` },
    });
  }

  await sendAdminMail({
    subject: `Yeni sipariş — ${order.orderNumber}`,
    paragraphs: [
      `${order.user?.company?.companyName ?? customerName} yeni bir sipariş verdi.`,
      `Ödeme yöntemi: ${order.paymentMethod === "BANK_TRANSFER" ? "Havale / EFT" : "Kredi kartı / iletişim"}`,
      ...(order.customerNote ? [`Müşteri notu: ${order.customerNote}`] : []),
    ],
    rows: [
      ...totalRows,
      [
        "İletişim",
        [order.contactName, order.contactPhone, customerEmail].filter(Boolean).join(" · "),
      ],
    ],
    action: { label: "Panelde aç", href: `/yonetim/siparisler/${order.id}` },
    replyTo: customerEmail ?? undefined,
  });
}

export async function notifyOrderStatusChanged(
  orderId: string,
  status: OrderStatus,
  note: string | null,
) {
  if (SILENT_STATUSES.includes(status)) return;

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      orderNumber: true,
      contactEmail: true,
      contactName: true,
      user: { select: { name: true, email: true } },
      shipments: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { carrier: true, trackingNumber: true, trackingUrl: true },
      },
    },
  });
  if (!order) return;

  const to = order.contactEmail ?? order.user?.email;
  if (!to) return;

  const meta = ORDER_STATUS_META[status];
  const paragraphs = [
    `Merhaba ${order.user?.name ?? order.contactName ?? ""},`,
    `${order.orderNumber} numaralı siparişinizin durumu güncellendi: ${meta.label}.`,
  ];
  if (meta.hint) paragraphs.push(meta.hint);
  if (note) paragraphs.push(`Not: ${note}`);

  const shipment = order.shipments[0];
  if (status === "SHIPPED" && shipment) {
    paragraphs.push(
      [
        `Kargo firması: ${shipment.carrier}`,
        shipment.trackingNumber && `Takip no: ${shipment.trackingNumber}`,
      ]
        .filter(Boolean)
        .join("\n"),
    );
  }

  await sendMail({
    to,
    subject: `${meta.label} — ${order.orderNumber}`,
    paragraphs,
    action:
      status === "SHIPPED" && shipment?.trackingUrl
        ? { label: "Kargoyu takip et", href: shipment.trackingUrl }
        : { label: "Siparişi görüntüle", href: `/hesabim/${order.orderNumber}` },
  });
}

export async function notifyQuoteRequested(quoteId: string) {
  const quote = await prisma.quoteRequest.findUnique({ where: { id: quoteId } });
  if (!quote) return;

  await sendAdminMail({
    subject: `Yeni teklif talebi — ${quote.companyName ?? quote.name}`,
    paragraphs: quote.message ? [quote.message] : ["Mesaj yazılmamış."],
    rows: [
      ["Ad soyad", quote.name],
      ...(quote.companyName ? ([["Firma", quote.companyName]] as Array<[string, string]>) : []),
      ["E-posta", quote.email],
      ["Telefon", quote.phone],
      ...(quote.quantity
        ? ([["Adet", quote.quantity.toLocaleString("tr-TR")]] as Array<[string, string]>)
        : []),
    ],
    action: { label: "Teklif taleplerini aç", href: "/yonetim/teklifler" },
    replyTo: quote.email,
  });

  await sendMail({
    to: quote.email,
    subject: "Teklif talebiniz alındı",
    paragraphs: [
      `Merhaba ${quote.name},`,
      "Teklif talebiniz bize ulaştı. Adet, ölçü ve baskı detaylarına göre fiyat teklifimizi en kısa sürede ileteceğiz.",
      "Varsa logo veya tasarım dosyanızı bu e-postaya yanıt olarak gönderebilirsiniz.",
    ],
  });
}
