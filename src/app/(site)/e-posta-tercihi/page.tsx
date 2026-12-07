import { prisma } from "@/lib/prisma";
import { verifyUnsubscribeToken } from "@/lib/cart-reminders";
import { setReminderPreference } from "./actions";

export const metadata = { title: "E-posta tercihi", robots: { index: false } };

/**
 * Hatırlatma e-postalarındaki "almak istemiyorum" bağlantısının sayfası.
 * Bağlantıyı açmak tek başına bir şey değiştirmez (e-posta tarayıcıları
 * bağlantıları önceden açabiliyor); müşteri butona basınca tercih kaydedilir.
 */
export default async function EmailPreferencePage({
  searchParams,
}: {
  searchParams: Promise<{ u?: string; t?: string }>;
}) {
  const { u: userId = "", t: token = "" } = await searchParams;
  const valid = Boolean(userId && token && verifyUnsubscribeToken(userId, token));
  const user = valid
    ? await prisma.user.findUnique({
        where: { id: userId },
        select: { email: true, remindersOptOut: true },
      })
    : null;

  return (
    <div className="shell max-w-xl py-16">
      <h1 className="text-3xl font-bold">E-posta tercihi</h1>

      {!user ? (
        <p className="text-ink-soft mt-4">
          Bağlantı geçersiz ya da eksik. E-postadaki bağlantıyı tam olarak açtığınızdan emin olun.
        </p>
      ) : (
        <form action={setReminderPreference} className="panel mt-6 px-5 py-5">
          <input type="hidden" name="u" value={userId} />
          <input type="hidden" name="t" value={token} />
          <p className="text-ink-soft">
            <span className="text-ink font-medium">{user.email}</span> adresine sepet hatırlatma
            e-postaları{" "}
            {user.remindersOptOut ? (
              <span className="text-sage-600 font-medium">gönderilmiyor.</span>
            ) : (
              <span className="font-medium">gönderiliyor.</span>
            )}
          </p>
          <p className="text-ink-muted mt-2 text-sm">
            Sipariş, ödeme, baskı onayı ve kargo bilgilendirmeleri bu tercihten etkilenmez;
            siparişiniz olduğu sürece gönderilir.
          </p>
          {user.remindersOptOut ? (
            <button name="tercih" value="katil" className="btn btn-ghost mt-5">
              Hatırlatmaları yeniden al
            </button>
          ) : (
            <button name="tercih" value="cik" className="btn btn-primary mt-5">
              Hatırlatmaları almak istemiyorum
            </button>
          )}
        </form>
      )}
    </div>
  );
}
