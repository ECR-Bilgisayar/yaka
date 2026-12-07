import { prisma } from "@/lib/prisma";
import { deleteObject } from "@/lib/storage";
import { consumePasswordResetTokens } from "@/lib/password-reset";
import type { OrderStatus } from "@/generated/prisma/enums";

/**
 * KVKK — ilgili kişinin hakları: verilerini alma ve hesabını kapatma.
 *
 * Hesap kapatılınca kişisel veriler silinir ya da anonimleşir. Siparişler
 * (içlerindeki fatura/teslimat bilgileriyle) vergi ve ticaret mevzuatındaki
 * saklama yükümlülüğü nedeniyle kalır; kullanıcı kaydı silinmez, kimliksiz
 * hale getirilir ki siparişler sahipsiz kalmasın ve raporlar bozulmasın.
 */

/** Hesap bu durumlardaki bir sipariş varken kapatılamaz — iş sürüyor */
export const CLOSED_ORDER_STATUSES: OrderStatus[] = ["DELIVERED", "CANCELLED", "DRAFT"];

export const DELETED_NAME = "Kapatılmış hesap";

export function anonymousEmail(userId: string) {
  return `kapatildi-${userId}@silinmis.invalid`;
}

// ------------------------------------------------------------ veri indirme

/** Kullanıcı hakkında tutulan veriler — okunabilir anahtarlarla JSON */
export async function exportAccountData(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      email: true,
      name: true,
      phone: true,
      accountType: true,
      remindersOptOut: true,
      createdAt: true,
      company: {
        select: {
          companyName: true,
          taxOffice: true,
          taxNumber: true,
          isEInvoice: true,
          eInvoiceTag: true,
        },
      },
      addresses: {
        select: {
          kind: true,
          title: true,
          recipient: true,
          phone: true,
          city: true,
          district: true,
          line: true,
          postCode: true,
        },
      },
      cart: {
        select: {
          items: {
            select: {
              quantity: true,
              selectedOptions: true,
              customerNote: true,
              createdAt: true,
              product: { select: { name: true } },
            },
          },
        },
      },
      uploads: {
        select: { originalName: true, mimeType: true, sizeBytes: true, createdAt: true },
      },
      cartReminders: { select: { sentAt: true, clickedAt: true } },
      orders: {
        orderBy: { createdAt: "asc" },
        select: {
          orderNumber: true,
          createdAt: true,
          status: true,
          paymentMethod: true,
          paymentStatus: true,
          subtotal: true,
          shippingCost: true,
          taxAmount: true,
          grandTotal: true,
          contactName: true,
          contactEmail: true,
          contactPhone: true,
          billingSnapshot: true,
          shippingSnapshot: true,
          customerNote: true,
          termsAcceptedAt: true,
          paidAt: true,
          deliveredAt: true,
          items: { select: { productName: true, quantity: true, lineTotal: true } },
          // Müşteriye gösterilen geçmiş; iç notlar şirketin kendi kaydıdır
          events: {
            where: { isPublic: true },
            orderBy: { createdAt: "asc" },
            select: { status: true, note: true, createdAt: true },
          },
          transferNote: {
            select: {
              senderName: true,
              bankName: true,
              amount: true,
              transferDate: true,
              status: true,
            },
          },
          shipments: { select: { carrier: true, trackingNumber: true, shippedAt: true } },
          invoices: { select: { number: true, issuedAt: true, note: true } },
          proofs: { select: { version: true, status: true, customerNote: true, sentAt: true } },
        },
      },
    },
  });
  if (!user) return null;

  const quotes = await prisma.quoteRequest.findMany({
    where: { email: { equals: user.email, mode: "insensitive" } },
    select: {
      name: true,
      companyName: true,
      email: true,
      phone: true,
      quantity: true,
      message: true,
      createdAt: true,
    },
  });

  return {
    olusturulma: new Date().toISOString(),
    aciklama:
      "Logolu Yaka İpi hesabınızla ilgili tuttuğumuz veriler. Yüklediğiniz dosyaların kendisi bu dosyada yok; listesi var, dosyaları sipariş sayfalarınızdan indirebilirsiniz.",
    hesap: {
      eposta: user.email,
      adSoyad: user.name,
      telefon: user.phone,
      hesapTuru: user.accountType === "CORPORATE" ? "Kurumsal" : "Bireysel",
      hatirlatmaEpostalari: user.remindersOptOut ? "Kapalı" : "Açık",
      kayitTarihi: user.createdAt,
    },
    firma: user.company,
    adresler: user.addresses,
    sepet: user.cart?.items.map(({ product, ...item }) => ({ urun: product.name, ...item })) ?? [],
    yuklenenDosyalar: user.uploads,
    sepetHatirlatmalari: user.cartReminders,
    siparisler: user.orders,
    teklifTalepleri: quotes,
  };
}

// ------------------------------------------------------------ hesap kapatma

export type CloseResult =
  | { ok: true; formerEmail: string; formerName: string; removedFiles: number }
  | { ok: false; reason: "not_found" | "open_orders"; openOrders?: string[] };

export async function closeAccount(userId: string): Promise<CloseResult> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, name: true, deletedAt: true },
  });
  if (!user || user.deletedAt) return { ok: false, reason: "not_found" };

  const open = await prisma.order.findMany({
    where: { userId, status: { notIn: CLOSED_ORDER_STATUSES } },
    select: { orderNumber: true },
  });
  if (open.length > 0) {
    return { ok: false, reason: "open_orders", openOrders: open.map((o) => o.orderNumber) };
  }

  // Siparişe bağlı olmayan tasarım dosyaları silinir; siparişte kullanılanlar
  // üretim ve fatura kaydının parçası olarak kalır
  const orphanUploads = await prisma.upload.findMany({
    where: { uploadedById: userId, orderItems: { none: {} }, proofs: { none: {} } },
    select: { id: true, storageKey: true },
  });

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: {
        name: DELETED_NAME,
        email: anonymousEmail(userId),
        phone: null,
        image: null,
        emailVerified: null,
        passwordHash: null,
        remindersOptOut: true,
        deletedAt: new Date(),
      },
    });
    await tx.companyProfile.deleteMany({ where: { userId } });
    await tx.address.deleteMany({ where: { userId } });
    await tx.cart.deleteMany({ where: { userId } });
    await tx.account.deleteMany({ where: { userId } });
    await tx.session.deleteMany({ where: { userId } });
    await tx.upload.deleteMany({ where: { id: { in: orphanUploads.map((u) => u.id) } } });
    // Siparişe dönmemiş teklif talepleri: iletişim bilgisi ve mesaj silinir
    await tx.quoteRequest.updateMany({
      where: { email: { equals: user.email, mode: "insensitive" }, orderId: null },
      data: {
        name: DELETED_NAME,
        email: anonymousEmail(userId),
        phone: "-",
        companyName: null,
        message: null,
        adminNote: null,
      },
    });
  });

  await consumePasswordResetTokens(user.email);

  // Depodaki dosyalar işlem dışında; biri silinemezse diğerleri yine silinsin
  const removed = await Promise.allSettled(
    orphanUploads.map((upload) => deleteObject(upload.storageKey)),
  );

  return {
    ok: true,
    formerEmail: user.email,
    formerName: user.name,
    removedFiles: removed.filter((result) => result.status === "fulfilled").length,
  };
}
