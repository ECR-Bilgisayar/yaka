import { prisma } from "@/lib/prisma";
import { formatLira } from "@/lib/money";
import { ORDER_STATUS_META } from "@/lib/order-status";
import { sendAdminMail, sendMail } from "@/lib/mail";
import type { OrderStatus } from "@/generated/prisma/enums";
import { contractFileName, loadContract, renderContractHtml } from "@/lib/contract";
import { getObject } from "@/lib/storage";
import { cardProvider } from "@/lib/payments/service";

/** Onaylanmış sözleşme varsa e-posta eki olarak */
async function contractAttachment(orderId: string) {
  const loaded = await loadContract({ id: orderId });
  if (!loaded?.contract) return undefined;
  return [
    {
      filename: contractFileName(loaded.contract.orderNumber),
      content: renderContractHtml(loaded.contract),
      contentType: "text/html; charset=utf-8",
    },
  ];
}

/**
 * Sipariş ve teklif e-postaları.
 *
 * Hepsi server action'larda `after()` ile çağrılıyor: e-posta yanıt
 * gönderildikten sonra gider, SMTP yavaş ya da kapalıysa müşteri beklemez.
 * Fonksiyonlar kendi verilerini veritabanından okur, çağıran sadece kimliği verir.
 */

/** Müşteriye e-posta atılmayan durumlar — taslak iç kullanım */
const SILENT_STATUSES: OrderStatus[] = ["DRAFT"];

/**
 * Sipariş e-postaları.
 *
 * `fromQuote`: sipariş yönetici tarafından teklif talebinden oluşturuldu.
 * Giriş metni buna göre değişir, yöneticiye "yeni sipariş" gitmez (zaten
 * kendisi oluşturdu). `inviteHref` varsa müşterinin hesabı yeni açılmıştır;
 * buton "şifreni belirle" sayfasına gider.
 */
export async function notifyOrderPlaced(
  orderId: string,
  options: { fromQuote?: boolean; inviteHref?: string | null } = {},
) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      user: {
        select: {
          name: true,
          email: true,
          accountType: true,
          company: { select: { companyName: true } },
        },
      },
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
      options.fromQuote
        ? `Görüştüğümüz teklif doğrultusunda ${order.orderNumber} numaralı siparişinizi oluşturduk. Kalemler ve tutar aşağıda.`
        : `${order.orderNumber} numaralı siparişinizi aldık. Teşekkür ederiz.`,
    ];
    if (options.inviteHref) {
      paragraphs.push(
        `Siparişinizi takip edebilmeniz, ödemenizi bildirebilmeniz ve baskı onayı verebilmeniz için ${customerEmail} adresiyle bir hesap açtık. Aşağıdaki butondan şifrenizi belirleyip giriş yapabilirsiniz (bağlantı 7 gün geçerli).`,
      );
    }
    if (options.fromQuote) {
      paragraphs.push(
        order.user?.accountType === "CORPORATE"
          ? "Ödemeden önce sipariş sayfanızda kalemleri ve tutarı kontrol edip faturanın kesileceği firma bilgilerini (ünvan, vergi dairesi, vergi no, fatura adresi) girmeniz ve mesafeli satış sözleşmesini onaylamanız gerekiyor."
          : "Ödemeden önce sipariş sayfanızda kalemleri ve tutarı kontrol edip mesafeli satış sözleşmesini onaylamanız gerekiyor; onay tek tıkla yapılıyor.",
      );
    }

    if (order.paymentMethod === "BANK_TRANSFER") {
      const accounts = await prisma.bankAccount.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
        select: { bankName: true, accountHolder: true, iban: true },
      });
      if (accounts.length > 0) {
        paragraphs.push(
          `${options.fromQuote ? "Onayınızdan sonra ödemeyi" : "Ödemeyi"} aşağıdaki hesaplardan birine havale/EFT ile yapabilirsiniz. Açıklama alanına sipariş numaranızı (${order.orderNumber}) yazmanız yeterli.`,
          accounts
            .map((account) => `${account.bankName} — ${account.accountHolder}\n${account.iban}`)
            .join("\n\n"),
        );
        if (await cardProvider()) {
          paragraphs.push("Dilerseniz sipariş sayfanızdan kartla (3D Secure) da ödeyebilirsiniz.");
        }
      }
    } else if (await cardProvider()) {
      paragraphs.push(
        `${options.fromQuote ? "Onayınızdan sonra ödemeyi" : "Ödemeyi"} sipariş sayfanızdan kartla (3D Secure) yapabilirsiniz.`,
      );
    } else {
      paragraphs.push("Ödeme için kısa süre içinde sizinle iletişime geçeceğiz.");
    }

    paragraphs.push(
      "Ödemeniz bize ulaştığında baskı öncesi onay görselinizi hazırlayıp gönderiyoruz; onayınız olmadan üretime başlamıyoruz.",
    );

    // Sitedeki siparişte sözleşme ödeme adımında onaylandı: onaylanan metin ekte
    const attachments = order.termsAcceptedAt ? await contractAttachment(order.id) : undefined;
    if (attachments) {
      paragraphs.push(
        "Onayladığınız mesafeli satış sözleşmesi ektedir; sipariş sayfanızdan da her zaman görüntüleyebilirsiniz.",
      );
    }

    await sendMail({
      to: customerEmail,
      subject: options.fromQuote
        ? `Siparişiniz oluşturuldu — ${order.orderNumber}`
        : `Siparişiniz alındı — ${order.orderNumber}`,
      paragraphs,
      rows: totalRows,
      action: options.inviteHref
        ? { label: "Şifremi belirle", href: options.inviteHref }
        : { label: "Siparişi görüntüle", href: `/hesabim/${order.orderNumber}` },
      attachments,
    });
  }

  if (options.fromQuote) return;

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

// ------------------------------------------------------------------- havale

export async function notifyTransferDeclared(noticeId: string) {
  const notice = await prisma.bankTransferNotice.findUnique({
    where: { id: noticeId },
    include: {
      order: {
        select: {
          id: true,
          orderNumber: true,
          grandTotal: true,
          contactEmail: true,
          user: { select: { name: true, email: true, company: { select: { companyName: true } } } },
        },
      },
    },
  });
  if (!notice) return;

  const { order } = notice;
  const amountMismatch = Number(notice.amount) !== Number(order.grandTotal);

  await sendAdminMail({
    subject: `Havale bildirimi — ${order.orderNumber}`,
    paragraphs: [
      `${order.user?.company?.companyName ?? order.user?.name ?? notice.senderName} havale/EFT yaptığını bildirdi. Hesaba geçtiyse panelden onaylayın.`,
      ...(amountMismatch
        ? [
            `Dikkat: bildirilen tutar (${formatLira(notice.amount)}) sipariş toplamından (${formatLira(order.grandTotal)}) farklı.`,
          ]
        : []),
    ],
    rows: [
      ["Gönderen", notice.senderName],
      ["Banka", notice.bankName],
      ["Tutar", formatLira(notice.amount)],
      ["Tarih", notice.transferDate.toLocaleDateString("tr-TR")],
      ["Dekont", notice.receiptUrl ? "Eklendi" : "Eklenmedi"],
    ],
    action: { label: "Panelde aç", href: `/yonetim/siparisler/${order.id}` },
    replyTo: order.contactEmail ?? order.user?.email ?? undefined,
  });
}

export async function notifyTransferRejected(noticeId: string) {
  const notice = await prisma.bankTransferNotice.findUnique({
    where: { id: noticeId },
    include: {
      order: {
        select: {
          orderNumber: true,
          contactEmail: true,
          contactName: true,
          user: { select: { name: true, email: true } },
        },
      },
    },
  });
  if (!notice) return;

  const to = notice.order.contactEmail ?? notice.order.user?.email;
  if (!to) return;

  await sendMail({
    to,
    subject: `Havale bildiriminiz doğrulanamadı — ${notice.order.orderNumber}`,
    paragraphs: [
      `Merhaba ${notice.order.user?.name ?? notice.order.contactName ?? ""},`,
      `${notice.transferDate.toLocaleDateString("tr-TR")} tarihli ${formatLira(notice.amount)} tutarındaki havale bildiriminizi hesaplarımızda eşleştiremedik.`,
      ...(notice.adminNote ? [`Açıklama: ${notice.adminNote}`] : []),
      "Bilgileri kontrol edip sipariş sayfanızdan yeniden bildirebilir ya da bize ulaşabilirsiniz.",
    ],
    action: { label: "Siparişi görüntüle", href: `/hesabim/${notice.order.orderNumber}` },
  });
}

// --------------------------------------------------------- baskı öncesi onay

export async function notifyProofSent(proofId: string) {
  const proof = await prisma.proof.findUnique({
    where: { id: proofId },
    include: {
      order: {
        select: {
          orderNumber: true,
          contactEmail: true,
          contactName: true,
          user: { select: { name: true, email: true } },
        },
      },
    },
  });
  if (!proof) return;

  const to = proof.order.contactEmail ?? proof.order.user?.email;
  if (!to) return;

  await sendMail({
    to,
    subject: `Baskı onayınız bekleniyor — ${proof.order.orderNumber}`,
    paragraphs: [
      `Merhaba ${proof.order.user?.name ?? proof.order.contactName ?? ""},`,
      proof.version > 1
        ? `Siparişinizin güncellenmiş baskı görselini (${proof.version}. sürüm) hazırladık.`
        : "Siparişinizin baskı öncesi onay görselini hazırladık.",
      "Lütfen yazım, renk ve yerleşimi kontrol edip onaylayın ya da değişiklik isteyin. Onayınız olmadan üretime başlamıyoruz.",
      ...(proof.adminNote ? [`Notumuz: ${proof.adminNote}`] : []),
      ...(proof.expiresAt
        ? [`Yanıtınızı ${proof.expiresAt.toLocaleDateString("tr-TR")} tarihine kadar bekliyoruz.`]
        : []),
    ],
    action: { label: "Görseli incele ve onayla", href: `/hesabim/${proof.order.orderNumber}` },
  });
}

export async function notifyProofAnswered(proofId: string) {
  const proof = await prisma.proof.findUnique({
    where: { id: proofId },
    include: {
      order: {
        select: {
          id: true,
          orderNumber: true,
          contactEmail: true,
          user: { select: { name: true, email: true, company: { select: { companyName: true } } } },
        },
      },
    },
  });
  if (!proof) return;

  const who = proof.order.user?.company?.companyName ?? proof.order.user?.name ?? "Müşteri";
  const approved = proof.status === "APPROVED";

  await sendAdminMail({
    subject: approved
      ? `Baskı onaylandı — ${proof.order.orderNumber}`
      : `Revizyon istendi — ${proof.order.orderNumber}`,
    paragraphs: [
      approved
        ? `${who}, ${proof.version}. sürüm görseli onayladı. Sipariş üretime alınabilir.`
        : `${who}, ${proof.version}. sürüm görsel için değişiklik istedi.`,
      ...(proof.customerNote ? [`Müşteri notu: ${proof.customerNote}`] : []),
    ],
    action: { label: "Panelde aç", href: `/yonetim/siparisler/${proof.order.id}` },
    replyTo: proof.order.contactEmail ?? proof.order.user?.email ?? undefined,
  });
}

/**
 * Tekliften açılan siparişte müşteri sözleşmeyi sipariş sayfasında onayladı:
 * onaylanan metin e-postayla gönderilir (kalıcı kopya).
 */
export async function notifyTermsAccepted(orderId: string) {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      orderNumber: true,
      contactEmail: true,
      contactName: true,
      user: { select: { name: true, email: true } },
    },
  });
  const to = order?.contactEmail ?? order?.user?.email;
  if (!order || !to) return;

  const attachments = await contractAttachment(orderId);
  await sendMail({
    to,
    subject: `Mesafeli satış sözleşmeniz — ${order.orderNumber}`,
    paragraphs: [
      `Merhaba ${order.user?.name ?? order.contactName ?? ""},`,
      `${order.orderNumber} numaralı siparişiniz için mesafeli satış sözleşmesini onayladınız. ${
        attachments
          ? "Onayladığınız sözleşme ektedir; saklamanızı öneririz."
          : "Sözleşmeyi sipariş sayfanızdan görüntüleyebilirsiniz."
      }`,
    ],
    action: { label: "Siparişi görüntüle", href: `/hesabim/${order.orderNumber}` },
    attachments,
  });
}

/** E-postaya eklenecek en büyük fatura dosyası; büyükse yalnızca bağlantı */
const MAX_INVOICE_ATTACHMENT_BYTES = 5 * 1024 * 1024;

/** Siparişe fatura eklendi: müşteriye dosya ekiyle e-posta */
export async function notifyInvoiceIssued(invoiceId: string) {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    select: {
      id: true,
      number: true,
      issuedAt: true,
      note: true,
      upload: {
        select: { storageKey: true, originalName: true, mimeType: true, sizeBytes: true },
      },
      order: {
        select: {
          orderNumber: true,
          grandTotal: true,
          contactEmail: true,
          contactName: true,
          user: { select: { name: true, email: true, deletedAt: true } },
        },
      },
    },
  });
  if (!invoice || invoice.order.user?.deletedAt) return;
  const to = invoice.order.contactEmail ?? invoice.order.user?.email;
  if (!to) return;

  const file =
    invoice.upload.sizeBytes <= MAX_INVOICE_ATTACHMENT_BYTES
      ? await getObject(invoice.upload.storageKey).catch(() => null)
      : null;

  const sent = await sendMail({
    to,
    subject: `Faturanız — ${invoice.order.orderNumber}`,
    paragraphs: [
      `Merhaba ${invoice.order.user?.name ?? invoice.order.contactName ?? ""},`,
      `${invoice.order.orderNumber} numaralı siparişinizin faturası kesildi${
        invoice.note ? ` (${invoice.note})` : ""
      }. ${file ? "Fatura ektedir; " : ""}Sipariş sayfanızdan da her zaman indirebilirsiniz.`,
    ],
    rows: [
      ["Fatura no", invoice.number],
      [
        "Fatura tarihi",
        invoice.issuedAt.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" }),
      ],
      ["Sipariş tutarı", formatLira(invoice.order.grandTotal)],
    ],
    action: {
      label: "Siparişi görüntüle",
      href: `/hesabim/${invoice.order.orderNumber}#faturalar`,
    },
    attachments: file
      ? [
          {
            filename: invoice.upload.originalName,
            content: file,
            contentType: invoice.upload.mimeType,
          },
        ]
      : undefined,
  });

  if (sent) {
    await prisma.invoice.update({ where: { id: invoice.id }, data: { emailedAt: new Date() } });
  }
}
