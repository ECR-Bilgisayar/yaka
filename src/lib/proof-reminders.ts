import { prisma } from "@/lib/prisma";
import { sendAdminMail, sendMail } from "@/lib/mail";
import { loadSettings, readNumber } from "@/lib/settings";

/**
 * Baskı onayı hatırlatması.
 *
 * Müşteriye gönderilen onay görselinin son günü (Proof.expiresAt — Ayarlar ›
 * Onay bekleme süresi) geçmiş ve müşteri hâlâ yanıt vermemişse:
 *   - son gün geçince müşteriye 1. hatırlatma,
 *   - ondan N gün sonra hâlâ yanıt yoksa 2. (son) hatırlatma — N panelden
 *     (Ayarlar › Üretim & onay › proof_second_reminder_days; 0 = gönderme),
 *   - yöneticiye o çalıştırmada hatırlatılan siparişlerin listesi gider.
 *
 * Sadece en son sürüm ve sipariş hâlâ "Onayınız Bekleniyor" durumundaysa.
 * Siparişle ilgili bilgilendirme olduğu için ret bağlantısı gerekmez.
 * Günlük zamanlanmış görev (/api/cron/gunluk) çalıştırır.
 */

const BATCH_LIMIT = 50;
/** İkinci hatırlatma, birinciden kaç gün sonra */
export const DEFAULT_SECOND_REMINDER_DAYS = 2;
/** Turu biten (ikinci gitti ya da yerine yeni sürüm geldi) görsel işareti */
const DONE = 2;

/** Panel değeri: boş → varsayılan, 0 → ikinci hatırlatma yok, 0–30 arası */
export function secondReminderDays(value: number | null): number {
  if (value === null) return DEFAULT_SECOND_REMINDER_DAYS;
  return Math.min(30, Math.max(0, Math.round(value)));
}
/**
 * Görev her gün aynı saatte çalışır ama birkaç dakika erken/geç başlayabilir;
 * tam 48 saat beklenirse ikinci hatırlatma bir gün kayabilirdi.
 */
const SCHEDULE_TOLERANCE_HOURS = 3;

export type ProofReminderRun = { candidates: number; sent: number };

export async function sendProofReminders(now = new Date()): Promise<ProofReminderRun> {
  const settings = await loadSettings(["proof_second_reminder_days"]);
  const intervalDays = secondReminderDays(readNumber(settings, "proof_second_reminder_days"));
  const secondDue = new Date(
    now.getTime() - (intervalDays * 24 - SCHEDULE_TOLERANCE_HOURS) * 3_600_000,
  );

  const proofs = await prisma.proof.findMany({
    where: {
      status: "SENT",
      expiresAt: { lte: now },
      order: { status: "PROOF_SENT" },
      OR: [
        { reminderCount: 0 },
        // 0 gün = ikinci hatırlatma kapalı
        ...(intervalDays > 0 ? [{ reminderCount: 1, reminderSentAt: { lte: secondDue } }] : []),
      ],
    },
    orderBy: { expiresAt: "asc" },
    take: BATCH_LIMIT,
    select: {
      id: true,
      version: true,
      orderId: true,
      sentAt: true,
      expiresAt: true,
      reminderCount: true,
      order: {
        select: {
          id: true,
          orderNumber: true,
          contactEmail: true,
          contactName: true,
          contactPhone: true,
          user: {
            select: {
              name: true,
              email: true,
              phone: true,
              company: { select: { companyName: true } },
            },
          },
          proofs: { orderBy: { version: "desc" }, take: 1, select: { id: true } },
        },
      },
    },
  });

  const reminded: Array<[string, string]> = [];

  for (const proof of proofs) {
    // Yerine yeni sürüm gönderildiyse eskisi için hatırlatma gitmez. Kuyruktan
    // düşsün diye işaretlenir; panelde zaten "yerine yenisi gönderildi" görünür.
    // İşaretlenmezse her gün yeniden okunur ve zamanla toplu sınırı doldururdu.
    if (proof.order.proofs[0]?.id !== proof.id) {
      await prisma.proof.update({
        where: { id: proof.id },
        data: { reminderSentAt: now, reminderCount: DONE },
      });
      continue;
    }

    const round = proof.reminderCount + 1;
    // İkinci tur her zaman son turdur
    const isLast = round >= 2;
    const to = proof.order.contactEmail ?? proof.order.user?.email;
    // Önce işaretle: e-posta gitmese de aynı tur her gün yeniden denenmesin
    await prisma.proof.update({
      where: { id: proof.id },
      data: { reminderSentAt: now, reminderCount: round },
    });
    if (!to) continue;

    const deadline = proof.expiresAt!.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" });
    const ok = await sendMail({
      to,
      subject: isLast
        ? `Son hatırlatma: baskı onayınız bekleniyor — ${proof.order.orderNumber}`
        : `Baskı onayınızı bekliyoruz — ${proof.order.orderNumber}`,
      paragraphs: [
        `Merhaba ${proof.order.user?.name ?? proof.order.contactName ?? ""},`,
        isLast
          ? `${proof.order.orderNumber} numaralı siparişinizin baskı görseli hâlâ onayınızı bekliyor. Onay süresi ${deadline} tarihinde doldu ve ${intervalDays} gün önce size hatırlatma göndermiştik.`
          : `${proof.order.orderNumber} numaralı siparişiniz için ${proof.sentAt.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" })} tarihinde gönderdiğimiz baskı görselinin onay süresi ${deadline} tarihinde doldu.`,
        "Onayınız olmadan üretime başlayamıyoruz; onay geciktikçe teslim tarihi de ileri kayar. Görseli inceleyip onaylayabilir ya da değişiklik isteyebilirsiniz.",
        isLast
          ? "Bu, bu konudaki son hatırlatmamız. Sorunuz varsa bu e-postayı yanıtlamanız yeterli."
          : "Sorunuz varsa bu e-postayı yanıtlamanız yeterli.",
      ],
      action: {
        label: "Görseli incele ve onayla",
        href: `/hesabim/${proof.order.orderNumber}#onay`,
      },
    });

    await prisma.orderEvent.create({
      data: {
        orderId: proof.order.id,
        status: "PROOF_SENT",
        note: ok
          ? `Onay süresi doldu; müşteriye ${round}. hatırlatma e-postası gönderildi (v${proof.version}).`
          : `Onay süresi doldu; ${round}. hatırlatma e-postası gönderilemedi (v${proof.version}).`,
        isPublic: false,
      },
    });

    if (ok) {
      const who =
        proof.order.user?.company?.companyName ??
        proof.order.user?.name ??
        proof.order.contactName ??
        to;
      const phone = proof.order.contactPhone ?? proof.order.user?.phone;
      reminded.push([
        `${proof.order.orderNumber} · ${isLast ? "son hatırlatma" : intervalDays > 0 ? "1. hatırlatma" : "hatırlatma"}`,
        phone ? `${who} · ${phone}` : who,
      ]);
    }
  }

  if (reminded.length > 0) {
    await sendAdminMail({
      subject: `Onay süresi dolan ${reminded.length} sipariş`,
      paragraphs: [
        `Aşağıdaki siparişlerde baskı onayının son günü geçti; müşterilere bugün hatırlatma e-postası gönderildi. Son hatırlatmadan sonra başka e-posta gitmez — bu müşterileri telefonla aramanızı öneririz.`,
      ],
      rows: reminded,
      action: { label: "Siparişleri aç", href: "/yonetim/siparisler?durum=PROOF_SENT" },
    });
  }

  return { candidates: proofs.length, sent: reminded.length };
}
