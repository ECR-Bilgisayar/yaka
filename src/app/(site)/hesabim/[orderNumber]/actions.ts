"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { canDeclareTransfer, transitionOrder } from "@/lib/order-workflow";
import { notifyProofAnswered, notifyTransferDeclared } from "@/lib/notifications";
import { currentTerms, requiresTermsAcceptance } from "@/lib/terms";

export type ActionResult = { ok: true } | { ok: false; error: string };

/** Siparişi oturumdaki müşteriye ait olacak şekilde getirir */
async function ownedOrder(orderNumber: string) {
  const user = await getCurrentUser();
  if (!user) return { user: null, order: null } as const;

  const order = await prisma.order.findUnique({
    where: { orderNumber },
    select: {
      id: true,
      orderNumber: true,
      userId: true,
      status: true,
      paymentMethod: true,
      termsAcceptedAt: true,
      user: { select: { accountType: true } },
    },
  });
  if (!order || order.userId !== user.id) return { user, order: null } as const;
  return { user, order } as const;
}

const TERMS_REQUIRED = "Önce sipariş sayfanızın üstündeki mesafeli satış sözleşmesini onaylayın.";

function refresh(orderNumber: string, orderId: string) {
  revalidatePath(`/hesabim/${orderNumber}`);
  revalidatePath("/hesabim");
  revalidatePath(`/yonetim/siparisler/${orderId}`);
  revalidatePath("/yonetim/siparisler");
  revalidatePath("/yonetim");
}

// ------------------------------------------------------------ havale bildirimi

const DAY = 24 * 60 * 60 * 1000;

const transferSchema = z.object({
  orderNumber: z.string().min(1),
  senderName: z.string().trim().min(2, "Gönderen adını yazın.").max(120),
  bankName: z.string().trim().min(2, "Bankayı yazın.").max(80),
  amount: z.coerce.number().positive("Tutarı girin.").max(100_000_000),
  transferDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Tarihi seçin.")
    .transform((value) => new Date(`${value}T12:00:00`))
    .refine((date) => date.getTime() <= Date.now() + DAY, "Havale tarihi ileri bir tarih olamaz.")
    .refine((date) => date.getTime() >= Date.now() - 90 * DAY, "Havale tarihi çok eski görünüyor."),
  receiptUploadId: z.string().optional(),
});

export async function declareTransfer(payload: unknown): Promise<ActionResult> {
  const parsed = transferSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Bilgileri kontrol edin." };
  }
  const data = parsed.data;

  const { user, order } = await ownedOrder(data.orderNumber);
  if (!user) return { ok: false, error: "Oturumunuz kapanmış, yeniden giriş yapın." };
  if (!order) return { ok: false, error: "Sipariş bulunamadı." };
  if (requiresTermsAcceptance(order)) return { ok: false, error: TERMS_REQUIRED };
  if (!canDeclareTransfer(order)) {
    return { ok: false, error: "Bu sipariş için havale bildirimi beklenmiyor." };
  }

  // Muhasebe bir bildirimi incelerken ikincisi aynı ödemenin tekrarı olur
  const pending = await prisma.bankTransferNotice.count({
    where: { orderId: order.id, status: "DECLARED" },
  });
  if (pending > 0) {
    return {
      ok: false,
      error:
        "Bu sipariş için incelenmeyi bekleyen bir bildiriminiz var. Kontrol edip size döneceğiz.",
    };
  }

  let receiptUrl: string | null = null;
  if (data.receiptUploadId) {
    const receipt = await prisma.upload.findUnique({
      where: { id: data.receiptUploadId },
      select: { url: true, kind: true, uploadedById: true },
    });
    if (!receipt || receipt.uploadedById !== user.id || receipt.kind !== "RECEIPT") {
      return { ok: false, error: "Dekont dosyası bulunamadı, yeniden yükleyin." };
    }
    receiptUrl = receipt.url;
  }

  const notice = await prisma.$transaction(async (tx) => {
    const created = await tx.bankTransferNotice.create({
      data: {
        orderId: order.id,
        senderName: data.senderName,
        bankName: data.bankName,
        amount: data.amount,
        transferDate: data.transferDate,
        receiptUrl,
      },
      select: { id: true },
    });
    await tx.orderEvent.create({
      data: {
        orderId: order.id,
        status: order.status,
        note: "Havale bildiriminiz alındı; hesaplarımıza geçtiğinde ödemeyi onaylayacağız.",
        isPublic: true,
        actorId: user.id,
      },
    });
    return created;
  });

  refresh(order.orderNumber, order.id);
  after(() => notifyTransferDeclared(notice.id));
  return { ok: true };
}

// ---------------------------------------------------------- baskı öncesi onay

const proofSchema = z.discriminatedUnion("decision", [
  z.object({
    orderNumber: z.string().min(1),
    proofId: z.string().min(1),
    decision: z.literal("approve"),
    confirmed: z.literal(true, {
      message: "Onaylamadan önce görseli kontrol ettiğinizi işaretleyin.",
    }),
  }),
  z.object({
    orderNumber: z.string().min(1),
    proofId: z.string().min(1),
    decision: z.literal("revise"),
    note: z.string().trim().min(5, "Neyin değişmesini istediğinizi kısaca yazın.").max(2000),
  }),
]);

export async function answerProof(payload: unknown): Promise<ActionResult> {
  const parsed = proofSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Bilgileri kontrol edin." };
  }
  const data = parsed.data;

  const { user, order } = await ownedOrder(data.orderNumber);
  if (!user) return { ok: false, error: "Oturumunuz kapanmış, yeniden giriş yapın." };
  if (!order) return { ok: false, error: "Sipariş bulunamadı." };
  if (requiresTermsAcceptance(order)) return { ok: false, error: TERMS_REQUIRED };

  // Sadece en son gönderilen ve henüz yanıtlanmamış görsel yanıtlanabilir
  const latest = await prisma.proof.findFirst({
    where: { orderId: order.id },
    orderBy: { version: "desc" },
    select: { id: true, status: true, version: true },
  });
  if (
    !latest ||
    latest.id !== data.proofId ||
    latest.status !== "SENT" ||
    order.status !== "PROOF_SENT"
  ) {
    return { ok: false, error: "Bu görsel artık yanıt beklemiyor. Sayfayı yenileyin." };
  }

  const approved = data.decision === "approve";
  const customerNote = data.decision === "revise" ? data.note : null;

  await prisma.$transaction(async (tx) => {
    await tx.proof.update({
      where: { id: latest.id },
      data: {
        status: approved ? "APPROVED" : "REVISION_REQUESTED",
        customerNote,
        respondedAt: new Date(),
      },
    });
    await transitionOrder(tx, {
      orderId: order.id,
      status: approved ? "PROOF_APPROVED" : "REVISION_REQUESTED",
      note: approved
        ? `${latest.version}. sürüm görseli onayladınız.`
        : `Değişiklik talebiniz: ${customerNote}`,
      actorId: user.id,
    });
  });

  refresh(order.orderNumber, order.id);
  after(() => notifyProofAnswered(latest.id));
  return { ok: true };
}

// --------------------------------------------- mesafeli satış sözleşmesi

const termsSchema = z.object({
  orderNumber: z.string().min(1),
  accepted: z.literal(true, { message: "Sözleşmeyi okuduğunuzu ve onayladığınızı işaretleyin." }),
});

/**
 * Tekliften açılan siparişte müşteri sözleşmeyi ödeme sayfasında görmedi;
 * sipariş sayfasından onaylar. Onay tarih ve sözleşme sürümüyle kaydedilir.
 */
export async function acceptTerms(payload: unknown): Promise<ActionResult> {
  const parsed = termsSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Bilgileri kontrol edin." };
  }

  const { user, order } = await ownedOrder(parsed.data.orderNumber);
  if (!user) return { ok: false, error: "Oturumunuz kapanmış, yeniden giriş yapın." };
  if (!order) return { ok: false, error: "Sipariş bulunamadı." };
  if (order.termsAcceptedAt) return { ok: true };
  if (order.status === "CANCELLED") return { ok: false, error: "Bu sipariş iptal edilmiş." };
  // Kurumsal hesapta onay istenmiyor; sayfada kutu da çıkmıyor
  if (!requiresTermsAcceptance(order)) return { ok: true };

  const terms = await currentTerms();
  await prisma.$transaction([
    // Aynı anda iki istek gelirse ilk onay korunur
    prisma.order.updateMany({
      where: { id: order.id, termsAcceptedAt: null },
      data: { termsAcceptedAt: new Date(), termsVersion: terms.version },
    }),
    prisma.orderEvent.create({
      data: {
        orderId: order.id,
        status: order.status,
        note: "Mesafeli satış sözleşmesini onayladınız.",
        isPublic: true,
        actorId: user.id,
      },
    }),
  ]);

  refresh(order.orderNumber, order.id);
  return { ok: true };
}
