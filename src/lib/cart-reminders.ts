import { createHmac, timingSafeEqual } from "node:crypto";

import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { sendMail } from "@/lib/mail";
import { getPricedCart } from "@/lib/cart";
import { toLira } from "@/lib/money";
import { loadSettings, readBoolean, readNumber } from "@/lib/settings";

/**
 * Terk edilen sepet hatırlatması.
 *
 * Günlük zamanlanmış görev (/api/cron/gunluk) bu modülü çalıştırır.
 * Kurallar:
 *   - Panelde açık olmalı (Ayarlar › Sepet hatırlatma; varsayılan kapalı).
 *   - Sepete son dokunuştan en az `abandoned_cart_delay_hours` saat, en çok
 *     MAX_AGE_HOURS saat geçmiş olmalı — eski sepetler rahatsız edilmez.
 *   - Aynı sepet durumu için tek hatırlatma: sepete sonradan dokunulmadıkça
 *     ikinci e-posta gitmez.
 *   - Müşteri son dokunuştan sonra sipariş verdiyse gönderilmez.
 *   - Hatırlatmalardan çıkan (remindersOptOut) müşteriye gönderilmez.
 *
 * Her gönderim CartReminder olarak kaydedilir; e-postadaki bağlantı
 * hatırlatmayı tanır (dönüş) ve sonraki 7 gün içinde verilen ilk sipariş
 * hatırlatmaya bağlanır (Raporlar › Sepet hatırlatma).
 *
 * 6563 sayılı Kanun: tacir/esnafa önceden onay gerekmez ama her iletide ret
 * imkânı şart — e-postada tek tıkla çıkma bağlantısı var.
 */

const DEFAULT_DELAY_HOURS = 3;
const MAX_AGE_HOURS = 72;
/** Tek çalıştırmada gönderilecek en fazla e-posta — SMTP'yi boğmasın */
const BATCH_LIMIT = 50;
/** Hatırlatmadan sonra bu kadar gün içinde verilen sipariş hatırlatmaya yazılır */
export const ATTRIBUTION_DAYS = 7;

// ---------------------------------------------------------------- ret jetonu

function secret() {
  return process.env.AUTH_SECRET ?? "yaka-ipi-dev";
}

export function unsubscribeToken(userId: string) {
  return createHmac("sha256", secret()).update(`hatirlatma-ret|${userId}`).digest("base64url");
}

export function verifyUnsubscribeToken(userId: string, token: string) {
  const expected = Buffer.from(unsubscribeToken(userId));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function unsubscribeLinks(userId: string) {
  const query = `u=${encodeURIComponent(userId)}&t=${unsubscribeToken(userId)}`;
  return {
    pageUrl: `/e-posta-tercihi?${query}`,
    oneClickUrl: `/api/hatirlatma-iptal?${query}`,
  };
}

// ------------------------------------------------------------------ çalıştır

export type ReminderRun = {
  enabled: boolean;
  candidates: number;
  sent: number;
  skipped: number;
};

export async function sendCartReminders(now = new Date()): Promise<ReminderRun> {
  const settings = await loadSettings(["abandoned_cart_enabled", "abandoned_cart_delay_hours"]);
  if (!readBoolean(settings, "abandoned_cart_enabled", false)) {
    return { enabled: false, candidates: 0, sent: 0, skipped: 0 };
  }

  const delayHours = Math.max(
    1,
    readNumber(settings, "abandoned_cart_delay_hours") ?? DEFAULT_DELAY_HOURS,
  );
  const newest = new Date(now.getTime() - delayHours * 3_600_000);
  const oldest = new Date(now.getTime() - MAX_AGE_HOURS * 3_600_000);

  const carts = await prisma.cart.findMany({
    where: {
      // Son 72 saatte dokunulmuş kalemi olan sepetler
      items: { some: { updatedAt: { gte: oldest } } },
      user: { remindersOptOut: false, role: "CUSTOMER" },
    },
    select: {
      id: true,
      reminderSentAt: true,
      user: { select: { id: true, name: true, email: true } },
      items: {
        select: {
          quantity: true,
          createdAt: true,
          updatedAt: true,
          product: { select: { name: true } },
        },
      },
    },
  });

  let sent = 0;
  let skipped = 0;
  let candidates = 0;

  for (const cart of carts) {
    if (sent >= BATCH_LIMIT) break;

    const lastActivity = new Date(
      Math.max(
        ...cart.items.map((item) => Math.max(item.createdAt.getTime(), item.updatedAt.getTime())),
      ),
    );
    // Çok yeni (müşteri hâlâ alışverişte olabilir) ya da çok eski
    if (lastActivity > newest || lastActivity < oldest) continue;
    // Bu sepet durumu için zaten hatırlatıldı
    if (cart.reminderSentAt && cart.reminderSentAt >= lastActivity) continue;

    candidates += 1;

    const orderedSince = await prisma.order.count({
      where: { userId: cart.user.id, createdAt: { gte: lastActivity } },
    });
    if (orderedSince > 0) {
      skipped += 1;
      continue;
    }

    // Önce işaretle: e-posta gitse de gitmese de aynı sepete tekrar denenmesin
    await prisma.cart.update({ where: { id: cart.id }, data: { reminderSentAt: now } });

    // Sepet tutarı raporda "hatırlatılan sepetler" olarak görünür;
    // hesaplanamazsa hatırlatma yine gider
    const cartTotal = await getPricedCart(cart.user.id)
      .then((priced) => (priced.grandTotal > 0 ? toLira(priced.grandTotal) : null))
      .catch(() => null);
    const reminder = await prisma.cartReminder.create({
      data: { userId: cart.user.id, sentAt: now, itemCount: cart.items.length, cartTotal },
      select: { id: true },
    });

    const ok = await sendMail({
      to: cart.user.email,
      subject: "Sepetinizde ürünler bekliyor",
      paragraphs: [
        `Merhaba ${cart.user.name},`,
        "Sepetinize eklediğiniz ürünleri sizin için sakladık. Kaldığınız yerden devam edebilirsiniz.",
        "Fiyatlar sepeti açtığınız anda güncel fiyat listesine göre yeniden hesaplanır. Tasarım dosyanız ya da adetle ilgili sorunuz varsa bu e-postayı yanıtlamanız yeterli.",
      ],
      rows: cart.items.map((item) => [
        item.product.name,
        `${item.quantity.toLocaleString("tr-TR")} adet`,
      ]),
      action: { label: "Sepetime dön", href: `/sepet?h=${reminder.id}` },
      unsubscribe: unsubscribeLinks(cart.user.id),
    });

    if (ok) {
      sent += 1;
      await prisma.cartReminder.update({ where: { id: reminder.id }, data: { delivered: true } });
    } else {
      skipped += 1;
    }
  }

  return { enabled: true, candidates, sent, skipped };
}

// ------------------------------------------------------------- sonuç kaydı

/**
 * Müşteri e-postadaki bağlantıyla sepetine döndü. Yalnızca hatırlatmanın
 * sahibi oturum açmışken sayılır: kurumsal e-posta tarayıcılarının
 * bağlantıları önceden açması dönüş sayısını şişirmesin.
 */
export async function markReminderClicked(reminderId: string, userId: string) {
  await prisma.cartReminder.updateMany({
    where: { id: reminderId, userId, clickedAt: null },
    data: { clickedAt: new Date() },
  });
}

/**
 * Siparişi, müşterinin son ATTRIBUTION_DAYS gün içinde aldığı ve henüz
 * siparişe bağlanmamış en son hatırlatmasına bağlar. Sipariş oluşturma
 * işleminin içinde çağrılır.
 */
export async function attributeOrderToReminder(
  tx: Prisma.TransactionClient,
  input: { userId: string; orderId: string; now?: Date },
) {
  const now = input.now ?? new Date();
  const reminder = await tx.cartReminder.findFirst({
    where: {
      userId: input.userId,
      orderId: null,
      delivered: true,
      sentAt: { gte: new Date(now.getTime() - ATTRIBUTION_DAYS * 86_400_000), lte: now },
    },
    orderBy: { sentAt: "desc" },
    select: { id: true },
  });
  if (!reminder) return null;
  await tx.cartReminder.update({
    where: { id: reminder.id },
    data: { orderId: input.orderId, convertedAt: now },
  });
  return reminder.id;
}
