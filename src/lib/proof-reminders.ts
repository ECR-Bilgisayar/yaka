import { prisma } from "@/lib/prisma";
import { sendAdminMail, sendMail } from "@/lib/mail";

/**
 * Baskı onayı hatırlatması.
 *
 * Müşteriye gönderilen onay görselinin son günü (Proof.expiresAt — Ayarlar ›
 * Onay bekleme süresi) geçmiş ve müşteri hâlâ yanıt vermemişse:
 *   - müşteriye bir kez hatırlatma e-postası gider,
 *   - yöneticiye o çalıştırmada hatırlatılan siparişlerin listesi gider.
 *
 * Sadece en son sürüm ve sipariş hâlâ "Onayınız Bekleniyor" durumundaysa.
 * Siparişle ilgili bilgilendirme olduğu için ret bağlantısı gerekmez.
 * Günlük zamanlanmış görev (/api/cron/gunluk) çalıştırır.
 */

const BATCH_LIMIT = 50;

export type ProofReminderRun = { candidates: number; sent: number };

export async function sendProofReminders(now = new Date()): Promise<ProofReminderRun> {
  const proofs = await prisma.proof.findMany({
    where: {
      status: "SENT",
      reminderSentAt: null,
      expiresAt: { lte: now },
      order: { status: "PROOF_SENT" },
    },
    orderBy: { expiresAt: "asc" },
    take: BATCH_LIMIT,
    select: {
      id: true,
      version: true,
      orderId: true,
      sentAt: true,
      expiresAt: true,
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
      await prisma.proof.update({ where: { id: proof.id }, data: { reminderSentAt: now } });
      continue;
    }

    const to = proof.order.contactEmail ?? proof.order.user?.email;
    // Önce işaretle: e-posta gitmese de her gün yeniden denenmesin
    await prisma.proof.update({ where: { id: proof.id }, data: { reminderSentAt: now } });
    if (!to) continue;

    const deadline = proof.expiresAt!.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" });
    const ok = await sendMail({
      to,
      subject: `Baskı onayınızı bekliyoruz — ${proof.order.orderNumber}`,
      paragraphs: [
        `Merhaba ${proof.order.user?.name ?? proof.order.contactName ?? ""},`,
        `${proof.order.orderNumber} numaralı siparişiniz için ${proof.sentAt.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" })} tarihinde gönderdiğimiz baskı görselinin onay süresi ${deadline} tarihinde doldu.`,
        "Onayınız olmadan üretime başlayamıyoruz; onay geciktikçe teslim tarihi de ileri kayar. Görseli inceleyip onaylayabilir ya da değişiklik isteyebilirsiniz.",
        "Sorunuz varsa bu e-postayı yanıtlamanız yeterli.",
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
          ? `Onay süresi doldu; müşteriye hatırlatma e-postası gönderildi (v${proof.version}).`
          : `Onay süresi doldu; hatırlatma e-postası gönderilemedi (v${proof.version}).`,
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
      reminded.push([proof.order.orderNumber, phone ? `${who} · ${phone}` : who]);
    }
  }

  if (reminded.length > 0) {
    await sendAdminMail({
      subject: `Onay süresi dolan ${reminded.length} sipariş`,
      paragraphs: [
        "Aşağıdaki siparişlerde baskı onayının son günü geçti; müşterilere bugün hatırlatma e-postası gönderildi. Yanıt gelmezse telefonla aramanızı öneririz.",
      ],
      rows: reminded,
      action: { label: "Siparişleri aç", href: "/yonetim/siparisler?durum=PROOF_SENT" },
    });
  }

  return { candidates: proofs.length, sent: reminded.length };
}
