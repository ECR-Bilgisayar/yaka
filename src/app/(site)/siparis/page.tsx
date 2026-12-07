import Link from "next/link";
import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getPricedCart } from "@/lib/cart";
import { formatKurus } from "@/lib/money";
import { TrackOnMount } from "@/components/analytics";
import { CheckoutForm, type SavedAddress } from "./_components/checkout-form";

export const metadata = { title: "Siparişi tamamla" };

export default async function CheckoutPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/giris?devam=/siparis");

  const [cart, addresses, profile, termsPage] = await Promise.all([
    getPricedCart(user.id),
    prisma.address.findMany({
      where: { userId: user.id },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
    }),
    prisma.user.findUnique({
      where: { id: user.id },
      select: { name: true, phone: true, company: { select: { companyName: true } } },
    }),
    prisma.sitePage.findUnique({
      where: { slug: "mesafeli-satis-sozlesmesi" },
      select: { slug: true, isActive: true },
    }),
  ]);

  const priceable = cart.items.filter((item) => !item.requiresQuote);
  if (priceable.length === 0) redirect("/sepet");

  const savedAddresses: SavedAddress[] = addresses.map((address) => ({
    id: address.id,
    title: address.title,
    recipient: address.recipient,
    phone: address.phone,
    city: address.city,
    district: address.district,
    line: address.line,
    postCode: address.postCode,
  }));

  return (
    <div className="shell py-12 lg:py-16">
      <div className="rule">
        <p className="eyebrow">Sipariş</p>
      </div>
      <h1 className="display-lg mt-6">Teslimat ve fatura bilgileri.</h1>
      <TrackOnMount
        event={{
          name: "begin_checkout",
          params: {
            currency: "TRY",
            value: cart.subtotal / 100,
            items: priceable.map((item) => ({
              item_id: item.productSlug,
              item_name: item.productName,
              item_category: item.productKind,
              price: item.unitPrice / 100,
              quantity: item.quantity,
            })),
          },
        }}
      />

      <div className="mt-10 grid gap-6 lg:grid-cols-[1fr_360px] lg:items-start">
        <CheckoutForm
          addresses={savedAddresses}
          defaultRecipient={profile?.name ?? ""}
          defaultPhone={profile?.phone ?? ""}
          termsHref={termsPage?.isActive ? `/${termsPage.slug}` : null}
        />

        <aside className="panel lg:sticky lg:top-24">
          <div className="border-line border-b px-5 py-4">
            <h2 className="text-xl">Sipariş özeti</h2>
          </div>

          <ul className="divide-line-soft divide-y px-5">
            {priceable.map((item) => (
              <li key={item.id} className="flex justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium">{item.productName}</p>
                  <p className="text-ink-muted spec text-xs">{item.quantity} adet</p>
                </div>
                <span className="spec whitespace-nowrap">{formatKurus(item.lineTotal)}</span>
              </li>
            ))}
          </ul>

          <dl className="border-line space-y-2 border-t px-5 py-4 text-sm">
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
            <div className="border-line flex items-baseline justify-between border-t pt-3">
              <dt className="font-semibold">Toplam</dt>
              <dd className="spec text-xl font-bold">{formatKurus(cart.grandTotal)}</dd>
            </div>
          </dl>

          <div className="px-5 pb-5">
            <Link href="/sepet" className="btn btn-ghost w-full">
              Sepete dön
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
