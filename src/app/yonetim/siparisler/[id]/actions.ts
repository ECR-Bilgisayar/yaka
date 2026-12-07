"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { nextStatuses } from "@/lib/order-status";
import {
  notifyInvoiceIssued,
  notifyOrderStatusChanged,
  notifyProofSent,
  notifyTransferRejected,
} from "@/lib/notifications";
import {
  DEDICATED_TARGETS,
  PROOF_SENDABLE,
  SHIPPABLE,
  transitionOrder,
} from "@/lib/order-workflow";
import { loadSettings, readBoolean, readNumber } from "@/lib/settings";
import { OrderStatus } from "@/generated/prisma/enums";

const schema = z.object({
  orderId: z.string().min(1),
  status: z.enum(OrderStatus),
  note: z.string().max(1000).optional(),
  /** Not müşteri panelinde de görünsün mü */
  isPublic: z.boolean().default(true),
});

export type ActionResult = { ok: true } | { ok: false; error: string };

export async function updateOrderStatus(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const parsed = schema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Geçersiz istek." };

  const { orderId, status, note, isPublic } = parsed.data;

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { status: true, paidAt: true },
  });
  if (!order) return { ok: false, error: "Sipariş bulunamadı." };

  // Durum akışını serbest bırakmıyoruz; yanlış sıradaki geçiş üretimi karıştırır
  if (DEDICATED_TARGETS.includes(status)) {
    return {
      ok: false,
      error:
        status === "SHIPPED"
          ? "Kargoya vermek için Kargo bölümünü kullanın."
          : "Onay görselini Baskı öncesi onay bölümünden gönderin.",
    };
  }
  const proofRequired = readBoolean(
    await loadSettings(["proof_required"]),
    "proof_required",
    true,
  );
  if (!nextStatuses(order.status, { proofRequired }).includes(status)) {
    return {
      ok: false,
      error: "Bu sipariş mevcut durumundan seçilen duruma geçirilemez.",
    };
  }

  await prisma.$transaction((tx) =>
    transitionOrder(tx, {
      orderId,
      status,
      note: note || null,
      isPublic,
      actorId: admin.id,
      // Ödeme tarihi ilk tahsilatta yazılır; "beklemede"den geri dönüşte
      // değişirse satış raporunda sipariş başka döneme kayar
      data:
        status === "PAYMENT_RECEIVED"
          ? { paidAt: order.paidAt ?? new Date(), paymentStatus: "PAID" }
          : undefined,
    }),
  );

  revalidatePath(`/yonetim/siparisler/${orderId}`);
  revalidatePath("/yonetim/siparisler");
  revalidatePath("/yonetim");

  // Müşteriye görünür geçişlerde e-posta; iç notlu geçişler sessiz kalır
  if (isPublic) {
    after(() => notifyOrderStatusChanged(orderId, status, note || null));
  }

  return { ok: true };
}

const noteSchema = z.object({
  orderId: z.string().min(1),
  adminNote: z.string().max(4000),
});

export async function saveAdminNote(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const parsed = noteSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Geçersiz istek." };

  await prisma.order.update({
    where: { id: parsed.data.orderId },
    data: { adminNote: parsed.data.adminNote || null },
  });

  revalidatePath(`/yonetim/siparisler/${parsed.data.orderId}`);
  return { ok: true };
}

function refreshOrder(orderId: string, orderNumber?: string) {
  revalidatePath(`/yonetim/siparisler/${orderId}`);
  revalidatePath("/yonetim/siparisler");
  revalidatePath("/yonetim");
  if (orderNumber) revalidatePath(`/hesabim/${orderNumber}`);
}

// ------------------------------------------------------------ havale onayı

const transferDecisionSchema = z.discriminatedUnion("decision", [
  z.object({ noticeId: z.string().min(1), decision: z.literal("confirm") }),
  z.object({
    noticeId: z.string().min(1),
    decision: z.literal("reject"),
    reason: z.string().trim().min(3, "Müşteriye gidecek açıklamayı yazın.").max(1000),
  }),
]);

/**
 * Havale bildirimi onayı: ödeme kaydı açılır, sipariş "ödeme bekleniyor"daysa
 * "ödeme alındı"ya geçer ve müşteriye e-posta gider. Red: müşteriye neden
 * yazılır, yeniden bildirebilir.
 */
export async function decideTransfer(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const parsed = transferDecisionSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Geçersiz istek." };
  }
  const data = parsed.data;

  const notice = await prisma.bankTransferNotice.findUnique({
    where: { id: data.noticeId },
    include: { order: { select: { id: true, orderNumber: true, status: true } } },
  });
  if (!notice) return { ok: false, error: "Bildirim bulunamadı." };
  if (notice.status !== "DECLARED") return { ok: false, error: "Bu bildirim zaten sonuçlanmış." };

  const { order } = notice;
  let movedToPaid = false;

  if (data.decision === "confirm") {
    await prisma.$transaction(async (tx) => {
      await tx.bankTransferNotice.update({
        where: { id: notice.id },
        data: { status: "CONFIRMED" },
      });
      await tx.payment.create({
        data: {
          orderId: order.id,
          method: "BANK_TRANSFER",
          status: "PAID",
          amount: notice.amount,
          paidAt: notice.transferDate,
          providerRef: `havale:${notice.id}`,
        },
      });
      if (order.status === "AWAITING_PAYMENT") {
        movedToPaid = true;
        await transitionOrder(tx, {
          orderId: order.id,
          status: "PAYMENT_RECEIVED",
          note: "Havale/EFT ödemeniz hesabımıza geçti.",
          actorId: admin.id,
          data: { paymentStatus: "PAID", paymentMethod: "BANK_TRANSFER", paidAt: new Date() },
        });
      }
    });

    if (movedToPaid) {
      after(() =>
        notifyOrderStatusChanged(
          order.id,
          "PAYMENT_RECEIVED",
          "Havale/EFT ödemeniz hesabımıza geçti.",
        ),
      );
    }
  } else {
    await prisma.$transaction(async (tx) => {
      await tx.bankTransferNotice.update({
        where: { id: notice.id },
        data: { status: "REJECTED", adminNote: data.reason },
      });
      await tx.orderEvent.create({
        data: {
          orderId: order.id,
          status: order.status,
          note: `Havale bildiriminiz doğrulanamadı: ${data.reason}`,
          isPublic: true,
          actorId: admin.id,
        },
      });
    });
    after(() => notifyTransferRejected(notice.id));
  }

  refreshOrder(order.id, order.orderNumber);
  return { ok: true };
}

// ---------------------------------------------------------- onay görseli

const proofSchema = z.object({
  orderId: z.string().min(1),
  uploadId: z.string().min(1, "Önce görseli yükleyin."),
  orderItemId: z.string().optional(),
  note: z.string().trim().max(2000).optional(),
});

export async function sendProof(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const parsed = proofSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Geçersiz istek." };
  }
  const data = parsed.data;

  const order = await prisma.order.findUnique({
    where: { id: data.orderId },
    select: {
      id: true,
      orderNumber: true,
      status: true,
      items: { select: { id: true } },
      proofs: { orderBy: { version: "desc" }, take: 1, select: { version: true } },
    },
  });
  if (!order) return { ok: false, error: "Sipariş bulunamadı." };
  if (!PROOF_SENDABLE.includes(order.status)) {
    return {
      ok: false,
      error: "Onay görseli ödeme alındıktan sonra ve üretimden önce gönderilebilir.",
    };
  }

  const upload = await prisma.upload.findUnique({
    where: { id: data.uploadId },
    select: { kind: true },
  });
  if (!upload || upload.kind !== "PROOF") {
    return { ok: false, error: "Görsel bulunamadı, yeniden yükleyin." };
  }
  if (data.orderItemId && !order.items.some((item) => item.id === data.orderItemId)) {
    return { ok: false, error: "Kalem bu siparişe ait değil." };
  }

  const settings = await loadSettings(["proof_expiry_days"]);
  const expiryDays = readNumber(settings, "proof_expiry_days");
  const version = (order.proofs[0]?.version ?? 0) + 1;

  const proof = await prisma.$transaction(async (tx) => {
    const created = await tx.proof.create({
      data: {
        orderId: order.id,
        orderItemId: data.orderItemId || null,
        uploadId: data.uploadId,
        version,
        adminNote: data.note || null,
        expiresAt: expiryDays ? new Date(Date.now() + expiryDays * 24 * 60 * 60 * 1000) : null,
      },
      select: { id: true },
    });
    await transitionOrder(tx, {
      orderId: order.id,
      status: "PROOF_SENT",
      note:
        version > 1
          ? `Güncellenmiş onay görseli gönderildi (${version}. sürüm).`
          : "Baskı öncesi onay görseli gönderildi.",
      actorId: admin.id,
    });
    return created;
  });

  refreshOrder(order.id, order.orderNumber);
  after(() => notifyProofSent(proof.id));
  return { ok: true };
}

// ------------------------------------------------------------------- kargo

const shipmentSchema = z.object({
  orderId: z.string().min(1),
  carrier: z.string().trim().min(2, "Kargo firmasını yazın.").max(80),
  trackingNumber: z.string().trim().max(80).optional(),
  trackingUrl: z
    .string()
    .trim()
    .max(500)
    .optional()
    .refine((value) => !value || /^https?:\/\//.test(value), "Takip adresi http ile başlamalı."),
  note: z.string().trim().max(1000).optional(),
});

export async function addShipment(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const parsed = shipmentSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Geçersiz istek." };
  }
  const data = parsed.data;

  const order = await prisma.order.findUnique({
    where: { id: data.orderId },
    select: { id: true, orderNumber: true, status: true },
  });
  if (!order) return { ok: false, error: "Sipariş bulunamadı." };
  if (!SHIPPABLE.includes(order.status)) {
    return { ok: false, error: "Kargo, baskı onayı alındıktan sonra girilebilir." };
  }

  const extraParcel = order.status === "SHIPPED";
  const note =
    data.note ||
    (extraParcel
      ? "Siparişinizin bir kolisi daha kargoya verildi."
      : "Siparişiniz kargoya verildi.");

  await prisma.$transaction(async (tx) => {
    await tx.shipment.create({
      data: {
        orderId: order.id,
        carrier: data.carrier,
        trackingNumber: data.trackingNumber || null,
        trackingUrl: data.trackingUrl || null,
        shippedAt: new Date(),
      },
    });
    await transitionOrder(tx, {
      orderId: order.id,
      status: "SHIPPED",
      note,
      actorId: admin.id,
    });
  });

  refreshOrder(order.id, order.orderNumber);
  after(() => notifyOrderStatusChanged(order.id, "SHIPPED", note));
  return { ok: true };
}

// ------------------------------------------------------------------ fatura

const invoiceSchema = z.object({
  orderId: z.string().min(1),
  uploadId: z.string().min(1),
  number: z.string().trim().min(3, "Fatura numarasını yazın.").max(40),
  issuedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fatura tarihini seçin."),
  note: z.string().trim().max(120).optional(),
  notify: z.boolean(),
});

/**
 * DIA'da kesilen faturanın dosyası siparişe eklenir. İstenirse müşteriye
 * e-postayla (dosya ekiyle) gönderilir; müşteri sipariş sayfasından indirir.
 */
export async function addInvoice(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const parsed = invoiceSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Bilgileri kontrol edin." };
  }
  const data = parsed.data;

  const [order, upload] = await Promise.all([
    prisma.order.findUnique({ where: { id: data.orderId }, select: { id: true } }),
    prisma.upload.findUnique({
      where: { id: data.uploadId },
      select: { kind: true, _count: { select: { invoices: true } } },
    }),
  ]);
  if (!order) return { ok: false, error: "Sipariş bulunamadı." };
  if (!upload || upload.kind !== "INVOICE" || upload._count.invoices > 0) {
    return { ok: false, error: "Fatura dosyasını yeniden yükleyin." };
  }

  const duplicate = await prisma.invoice.count({
    where: { orderId: order.id, number: data.number },
  });
  if (duplicate > 0) return { ok: false, error: "Bu numaralı fatura bu siparişe zaten eklenmiş." };

  const invoice = await prisma.$transaction(async (tx) => {
    const created = await tx.invoice.create({
      data: {
        orderId: order.id,
        uploadId: data.uploadId,
        number: data.number,
        // Türkiye saatiyle o günün öğlesi — saat dilimi yüzünden gün kaymasın
        issuedAt: new Date(`${data.issuedAt}T12:00:00+03:00`),
        note: data.note || null,
        createdById: admin.id,
      },
      select: { id: true },
    });
    await tx.orderEvent.create({
      data: {
        orderId: order.id,
        status: (
          await tx.order.findUniqueOrThrow({
            where: { id: order.id },
            select: { status: true },
          })
        ).status,
        note: `Fatura eklendi: ${data.number}`,
        isPublic: true,
        actorId: admin.id,
      },
    });
    return created;
  });

  // E-posta yanıttan önce gönderilir: panel "gönderildi / gönderilemedi"
  // durumunu hemen doğru göstersin (tek e-posta, yönetici işlemi)
  if (data.notify) await notifyInvoiceIssued(invoice.id);

  revalidatePath(`/yonetim/siparisler/${order.id}`);
  revalidatePath("/yonetim/siparisler");
  revalidatePath("/yonetim");
  return { ok: true };
}

/** Yanlış yüklenen faturayı kaldırır (dosya kaydıyla birlikte) */
export async function removeInvoice(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const parsed = z.object({ invoiceId: z.string().min(1) }).safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Geçersiz istek." };

  const invoice = await prisma.invoice.findUnique({
    where: { id: parsed.data.invoiceId },
    select: {
      id: true,
      orderId: true,
      number: true,
      uploadId: true,
      order: { select: { status: true } },
    },
  });
  if (!invoice) return { ok: false, error: "Fatura bulunamadı." };

  await prisma.$transaction([
    prisma.invoice.delete({ where: { id: invoice.id } }),
    prisma.orderEvent.create({
      data: {
        orderId: invoice.orderId,
        status: invoice.order.status,
        note: `Fatura kaldırıldı: ${invoice.number}`,
        isPublic: false,
        actorId: admin.id,
      },
    }),
  ]);

  revalidatePath(`/yonetim/siparisler/${invoice.orderId}`);
  revalidatePath("/yonetim/siparisler");
  revalidatePath("/yonetim");
  return { ok: true };
}
