"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { sendMail } from "@/lib/mail";
import { QuoteStatus } from "@/generated/prisma/enums";
import { toKurus, toLira } from "@/lib/money";
import { calculateOrderTotals } from "@/lib/pricing";
import { resolveShipping, type StoredOption } from "@/lib/cart";
import { generateOrderNumber } from "@/lib/order-number";
import { loadSettings, readBoolean, taxRate } from "@/lib/settings";
import { createInviteToken } from "@/lib/password-reset";
import { notifyOrderPlaced } from "@/lib/notifications";

export type ActionResult = { ok: true } | { ok: false; error: string };

function refresh() {
  revalidatePath("/yonetim/teklifler");
  revalidatePath("/yonetim");
}

const updateSchema = z.object({
  quoteId: z.string().min(1),
  status: z.enum(QuoteStatus),
  adminNote: z.string().max(10_000),
});

export async function updateQuote(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const parsed = updateSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: "Geçersiz istek." };

  await prisma.quoteRequest.update({
    where: { id: parsed.data.quoteId },
    data: { status: parsed.data.status, adminNote: parsed.data.adminNote.trim() || null },
  });

  refresh();
  return { ok: true };
}

const offerSchema = z.object({
  quoteId: z.string().min(1),
  message: z.string().trim().min(20, "Teklif metnini yazın.").max(10_000),
});

/**
 * Teklifi müşteriye e-postayla gönderir. Ayrı bir teklif tablosu yok:
 * gönderilen metin tarihiyle iç notun başına eklenir, durum "Teklif verildi"
 * olur. Böylece kime ne fiyat verildiği talebin üstünde kalır.
 */
export async function sendQuoteOffer(payload: unknown): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const parsed = offerSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Geçersiz istek." };
  }

  const quote = await prisma.quoteRequest.findUnique({ where: { id: parsed.data.quoteId } });
  if (!quote) return { ok: false, error: "Talep bulunamadı." };

  const registered = await prisma.user.count({ where: { email: quote.email.toLowerCase() } });

  const sent = await sendMail({
    to: quote.email,
    subject: "Fiyat teklifimiz",
    paragraphs: [
      `Merhaba ${quote.name},`,
      ...parsed.data.message
        .split(/\n\s*\n/)
        .map((block) => block.trim())
        .filter(Boolean),
      registered
        ? "Siparişinizi hesabınızdan verebilir ya da bu e-postayı yanıtlayarak bize ulaşabilirsiniz."
        : "Sipariş vermek için sitemizde ücretsiz hesap açabilir ya da bu e-postayı yanıtlayarak bize ulaşabilirsiniz.",
    ],
    action: registered
      ? { label: "Sipariş ver", href: "/" }
      : { label: "Hesap aç", href: "/kayit" },
  });

  if (!sent) {
    return {
      ok: false,
      error: "E-posta gönderilemedi. SMTP ayarlarını kontrol edin ya da teklifi elle iletin.",
    };
  }

  const stamp = new Date().toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" });
  const log = `— ${stamp} · ${admin.name ?? admin.email} teklif e-postası gönderdi:\n${parsed.data.message}`;

  await prisma.quoteRequest.update({
    where: { id: quote.id },
    data: {
      status: quote.status === "WON" ? "WON" : "QUOTED",
      adminNote: quote.adminNote ? `${log}\n\n${quote.adminNote}` : log,
    },
  });

  refresh();
  return { ok: true };
}

// ------------------------------------------------------- teklif → sipariş

const money = z.coerce
  .number()
  .min(0, "Tutar negatif olamaz.")
  .max(10_000_000)
  .refine((value) => Number.isFinite(value), "Tutarı kontrol edin.");

const addressSchema = z.object({
  recipient: z.string().trim().min(2, "Alıcı adını yazın."),
  phone: z.string().trim().min(10, "Alıcı telefonunu yazın."),
  city: z.string().trim().min(2, "İli yazın."),
  district: z.string().trim().min(2, "İlçeyi yazın."),
  line: z.string().trim().min(10, "Açık adresi yazın."),
  postCode: z.string().trim().max(10).optional(),
});

const convertSchema = z.object({
  quoteId: z.string().min(1),
  items: z
    .array(
      z.object({
        productId: z.string().min(1, "Ürün seçin."),
        quantity: z.coerce.number().int().min(1, "Adet en az 1 olmalı.").max(1_000_000),
        unitPrice: money.refine((value) => value > 0, "Birim fiyat girin."),
        setupFee: money,
        options: z.array(z.object({ optionCode: z.string(), valueCode: z.string() })),
        designUploadId: z.string().optional(),
      }),
    )
    .min(1, "En az bir kalem ekleyin.")
    .max(20),
  /** Boşsa panelin kargo kurallarından hesaplanır */
  shippingCost: z.union([money, z.null()]),
  address: z.union([addressSchema, z.null()]),
  customerNote: z.string().trim().max(2000).optional(),
});

export type ConvertResult =
  | { ok: true; orderId: string; orderNumber: string; newAccount: boolean }
  | { ok: false; error: string };

/**
 * Teklif talebini siparişe çevirir.
 *
 * - Fiyatı yönetici girer (pazarlıklı fiyat); tutarlar sunucuda kuruş
 *   cinsinden yeniden hesaplanır, istemciden toplam alınmaz.
 * - Talep eden sitede kayıtlı değilse şifresiz hesap açılır ve e-postayla
 *   7 gün geçerli "şifreni belirle" bağlantısı gider; müşteri ödeme
 *   bildirimi ve baskı onayını kendi sipariş sayfasından yapar.
 * - Teklif "Kazanıldı" olur ve siparişe bağlanır; ikinci kez çevrilemez.
 */
export async function convertQuoteToOrder(payload: unknown): Promise<ConvertResult> {
  const admin = await requireAdmin();
  if (!admin) return { ok: false, error: "Yönetici yetkisi gerekiyor." };

  const parsed = convertSchema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Bilgileri kontrol edin." };
  }
  const data = parsed.data;

  const quote = await prisma.quoteRequest.findUnique({ where: { id: data.quoteId } });
  if (!quote) return { ok: false, error: "Teklif talebi bulunamadı." };
  if (quote.orderId) return { ok: false, error: "Bu teklif zaten siparişe çevrilmiş." };

  // Ürünler ve seçenekleri — seçimler sunucudaki tanımlara göre doğrulanır
  const products = await prisma.product.findMany({
    where: { id: { in: data.items.map((item) => item.productId) } },
    include: {
      options: {
        include: { option: { include: { values: { where: { isActive: true } } } } },
      },
    },
  });
  const productById = new Map(products.map((product) => [product.id, product]));

  type Line = {
    product: (typeof products)[number];
    quantity: number;
    unitPrice: number;
    setupFee: number;
    lineTotal: number;
    selected: StoredOption[];
    designUploadId: string | null;
  };
  const lines: Line[] = [];
  for (const [index, item] of data.items.entries()) {
    const product = productById.get(item.productId);
    if (!product) return { ok: false, error: `${index + 1}. kalemin ürünü bulunamadı.` };

    const selected: StoredOption[] = [];
    for (const link of product.options) {
      const choice = item.options.find((option) => option.optionCode === link.option.code);
      if (!choice?.valueCode) {
        if (link.isRequired) {
          return { ok: false, error: `${product.name}: “${link.option.label}” seçin.` };
        }
        continue;
      }
      const value = link.option.values.find((candidate) => candidate.code === choice.valueCode);
      if (!value) return { ok: false, error: `${product.name}: “${link.option.label}” geçersiz.` };
      selected.push({
        optionCode: link.option.code,
        optionLabel: link.option.label,
        valueCode: value.code,
        valueLabel: value.label,
      });
    }

    if (item.designUploadId) {
      const upload = await prisma.upload.findUnique({
        where: { id: item.designUploadId },
        select: { kind: true },
      });
      if (upload?.kind !== "DESIGN") {
        return {
          ok: false,
          error: `${product.name}: tasarım dosyası bulunamadı, yeniden yükleyin.`,
        };
      }
    }

    const unitPrice = toKurus(item.unitPrice);
    const setupFee = toKurus(item.setupFee);
    lines.push({
      product,
      quantity: item.quantity,
      unitPrice,
      setupFee,
      lineTotal: unitPrice * item.quantity + setupFee,
      selected,
      designUploadId: item.designUploadId || null,
    });
  }

  const settings = await loadSettings(["tax_rate", "bank_transfer_enabled"]);
  const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
  const shipping =
    data.shippingCost === null ? await resolveShipping(subtotal) : toKurus(data.shippingCost);
  const rate = taxRate(settings);
  const totals = calculateOrderTotals({
    lineTotals: lines.map((line) => line.lineTotal),
    shippingCost: shipping,
    taxRate: rate,
  });

  const bankAccounts = readBoolean(settings, "bank_transfer_enabled", true)
    ? await prisma.bankAccount.count({ where: { isActive: true } })
    : 0;

  const email = quote.email.toLowerCase();
  const existingUser = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  const orderNumber = await generateOrderNumber();
  const stamp = new Date().toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" });

  const order = await prisma.$transaction(async (tx) => {
    const user =
      existingUser ??
      (await tx.user.create({
        data: {
          email,
          name: quote.name,
          phone: quote.phone,
          accountType: quote.companyName ? "CORPORATE" : "INDIVIDUAL",
          // Şifre müşteri tarafından davet bağlantısıyla belirlenir
          passwordHash: null,
        },
        select: { id: true },
      }));

    const created = await tx.order.create({
      data: {
        orderNumber,
        userId: user.id,
        status: "AWAITING_PAYMENT",
        paymentMethod: bankAccounts > 0 ? "BANK_TRANSFER" : "MOKA",
        paymentStatus: "PENDING",
        subtotal: toLira(totals.subtotal),
        shippingCost: toLira(totals.shippingCost),
        taxRate: rate,
        taxAmount: toLira(totals.taxAmount),
        grandTotal: toLira(totals.grandTotal),
        ...(data.address
          ? {
              shippingSnapshot: { title: "Teslimat adresi", ...data.address },
              billingSnapshot: {
                title: quote.companyName ?? "Fatura adresi",
                ...data.address,
              },
            }
          : {}),
        contactName: data.address?.recipient ?? quote.name,
        contactEmail: email,
        contactPhone: data.address?.phone ?? quote.phone,
        customerNote: data.customerNote || quote.message || null,
        adminNote: `${stamp} · teklif talebinden ${admin.name ?? admin.email} oluşturdu.`,
        items: {
          create: lines.map((line) => ({
            productId: line.product.id,
            productName: line.product.name,
            printWidthMm: line.product.printWidthMm,
            printHeightMm: line.product.printHeightMm,
            quantity: line.quantity,
            unitPrice: toLira(line.unitPrice),
            setupFee: toLira(line.setupFee),
            lineTotal: toLira(line.lineTotal),
            selectedOptions: line.selected,
            designUploadId: line.designUploadId,
          })),
        },
        events: {
          create: {
            status: "AWAITING_PAYMENT",
            note: "Teklifiniz doğrultusunda siparişiniz oluşturuldu.",
            isPublic: true,
            actorId: admin.id,
          },
        },
      },
      select: { id: true, orderNumber: true },
    });

    const log = `— ${stamp} · ${created.orderNumber} numaralı siparişe çevrildi.`;
    await tx.quoteRequest.update({
      where: { id: quote.id },
      data: {
        status: "WON",
        orderId: created.id,
        adminNote: quote.adminNote ? `${log}\n\n${quote.adminNote}` : log,
      },
    });

    return created;
  });

  // Yeni hesaba şifre belirleme bağlantısı
  const inviteHref = existingUser
    ? null
    : `/sifre-yenile?e=${encodeURIComponent(email)}&t=${encodeURIComponent(await createInviteToken(email))}`;

  after(() => notifyOrderPlaced(order.id, { fromQuote: true, inviteHref }));

  refresh();
  revalidatePath("/yonetim/siparisler");
  revalidatePath("/yonetim/musteriler");
  return { ok: true, orderId: order.id, orderNumber: order.orderNumber, newAccount: !existingUser };
}
