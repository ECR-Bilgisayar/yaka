import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";

import { getCurrentUser } from "@/lib/auth";
import { getPricedCart } from "@/lib/cart";
import { formatKurus } from "@/lib/money";
import { markReminderClicked } from "@/lib/cart-reminders";
import { CartItemRow } from "./_components/cart-item-row";

export const metadata = { title: "Sepet" };

export default async function CartPage({
  searchParams,
}: {
  searchParams: Promise<{ h?: string }>;
}) {
  // ?h=… : sepet hatırlatma e-postasındaki bağlantı (bkz. cart-reminders.ts)
  const { h: reminderId } = await searchParams;
  const user = await getCurrentUser();
  if (!user) {
    // Girişten sonra hatırlatma kimliğiyle dönülsün ki dönüş sayılsın
    const back = reminderId ? `/sepet?h=${encodeURIComponent(reminderId)}` : "/sepet";
    redirect(`/giris?devam=${encodeURIComponent(back)}`);
  }

  if (reminderId) after(() => markReminderClicked(reminderId, user.id));

  const cart = await getPricedCart(user.id);

  if (cart.items.length === 0) {
    return (
      <div className="shell py-20">
        <h1 className="display-lg">Sepetiniz boş.</h1>
        <p className="lede mt-4 max-w-md">
          Ürünü seçin, tasarımınızı yükleyin ve adedi belirleyin; fiyat anında karşınıza çıkar.
        </p>
        <Link href="/" className="btn btn-primary mt-8">
          Ürünlere göz at
        </Link>
      </div>
    );
  }

  return (
    <div className="shell py-12 lg:py-16">
      <div className="rule">
        <p className="eyebrow">Sepet</p>
      </div>
      <h1 className="display-lg mt-6">Siparişinizi gözden geçirin.</h1>
      <p className="text-ink-soft mt-3 text-sm">
        Sonraki adımlar: ödeme, baskı onayı, üretim ve kargo.{" "}
        <Link href="/nasil-siparis-verilir" className="text-flame-600 underline underline-offset-2">
          Nasıl sipariş verilir?
        </Link>
      </p>

      <div className="mt-10 grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
        <div className="space-y-3">
          {cart.items.map((item) => (
            <CartItemRow key={item.id} item={item} />
          ))}
        </div>

        <aside className="panel lg:sticky lg:top-24">
          <div className="border-line border-b px-5 py-4">
            <h2 className="text-xl">Özet</h2>
          </div>

          <dl className="space-y-2 px-5 py-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-ink-soft">Ara toplam</dt>
              <dd className="spec">{formatKurus(cart.subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-ink-soft">Kargo</dt>
              <dd className="spec">
                {cart.shippingCost === 0 ? "Ücretsiz" : formatKurus(cart.shippingCost)}
              </dd>
            </div>
            {cart.shippingNote && (
              <p className="text-ink-muted -mt-1 text-xs whitespace-pre-line">{cart.shippingNote}</p>
            )}
            <div className="flex justify-between">
              <dt className="text-ink-soft">KDV (%{cart.taxRate})</dt>
              <dd className="spec">{formatKurus(cart.taxAmount)}</dd>
            </div>
            <div className="border-line mt-2 flex items-baseline justify-between border-t pt-3">
              <dt className="font-semibold">Toplam</dt>
              <dd className="spec text-xl font-bold">{formatKurus(cart.grandTotal)}</dd>
            </div>
          </dl>

          <div className="px-5 pb-5">
            {cart.hasQuoteItems && (
              <p className="border-amber-line/30 text-ink-soft mb-3 rounded-[6px] border bg-[#fbf3e3] px-3 py-2 text-sm">
                Sepetinizde fiyatı teklife bağlı kalem var. Bu kalemler için size özel fiyat
                çıkarıyoruz — teklif formundan ulaşın.
              </p>
            )}

            {cart.subtotal > 0 ? (
              <Link href="/siparis" className="btn btn-primary w-full">
                Siparişi tamamla
              </Link>
            ) : (
              <Link href="/teklif" className="btn btn-primary w-full">
                Teklif iste
              </Link>
            )}

            <Link href="/" className="btn btn-ghost mt-2 w-full">
              Alışverişe devam et
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
