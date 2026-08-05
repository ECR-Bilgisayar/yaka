"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { placeOrder } from "../actions";

export type SavedAddress = {
  id: string;
  title: string;
  recipient: string;
  phone: string;
  city: string;
  district: string;
  line: string;
  postCode: string | null;
};

type AddressDraft = {
  title: string;
  recipient: string;
  phone: string;
  city: string;
  district: string;
  line: string;
  postCode: string;
};

const emptyAddress: AddressDraft = {
  title: "",
  recipient: "",
  phone: "",
  city: "",
  district: "",
  line: "",
  postCode: "",
};

export function CheckoutForm({
  addresses,
  defaultRecipient,
  defaultPhone,
  termsHref,
}: {
  addresses: SavedAddress[];
  defaultRecipient: string;
  defaultPhone: string;
  termsHref: string | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string>(addresses[0]?.id ?? "new");
  const [shipping, setShipping] = useState<AddressDraft>({
    ...emptyAddress,
    recipient: defaultRecipient,
    phone: defaultPhone,
  });
  const [billingSame, setBillingSame] = useState(true);
  const [billing, setBilling] = useState<AddressDraft>(emptyAddress);
  const [note, setNote] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [saveAddress, setSaveAddress] = useState(true);

  const usingSaved = selectedId !== "new";
  const savedAddress = addresses.find((address) => address.id === selectedId);

  function resolveShipping(): AddressDraft {
    if (usingSaved && savedAddress) {
      return {
        title: savedAddress.title,
        recipient: savedAddress.recipient,
        phone: savedAddress.phone,
        city: savedAddress.city,
        district: savedAddress.district,
        line: savedAddress.line,
        postCode: savedAddress.postCode ?? "",
      };
    }
    return shipping;
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await placeOrder({
        shipping: resolveShipping(),
        billingSameAsShipping: billingSame,
        billing: billingSame ? undefined : billing,
        customerNote: note,
        acceptedTerms: accepted,
        // Kayıtlı adres kullanılıyorsa tekrar kaydetmenin anlamı yok
        saveAddress: saveAddress && !usingSaved,
      });

      if (result.orderNumber) {
        router.push(`/siparis/${result.orderNumber}`);
      } else {
        setError(result.error ?? "Sipariş oluşturulamadı.");
      }
    });
  }

  return (
    <div className="space-y-4">
      <section className="panel px-5 py-5">
        <h2 className="text-xl">Teslimat adresi</h2>

        {addresses.length > 0 && (
          <div className="mt-4 space-y-2">
            {addresses.map((address) => (
              <label
                key={address.id}
                className={`flex cursor-pointer gap-3 rounded-[6px] border px-4 py-3 transition-colors ${
                  selectedId === address.id
                    ? "border-flame-500 bg-flame-50"
                    : "border-line bg-paper hover:border-ink-muted"
                }`}
              >
                <input
                  type="radio"
                  name="address"
                  className="accent-flame-500 mt-1 size-4"
                  checked={selectedId === address.id}
                  onChange={() => setSelectedId(address.id)}
                />
                <span className="min-w-0 text-sm">
                  <span className="block font-medium">{address.title}</span>
                  <span className="text-ink-soft block">
                    {address.recipient} · {address.phone}
                  </span>
                  <span className="text-ink-muted block">
                    {address.line}, {address.district}/{address.city}
                  </span>
                </span>
              </label>
            ))}

            <label
              className={`flex cursor-pointer items-center gap-3 rounded-[6px] border px-4 py-3 text-sm transition-colors ${
                selectedId === "new"
                  ? "border-flame-500 bg-flame-50"
                  : "border-line bg-paper hover:border-ink-muted"
              }`}
            >
              <input
                type="radio"
                name="address"
                className="accent-flame-500 size-4"
                checked={selectedId === "new"}
                onChange={() => setSelectedId("new")}
              />
              Yeni adres gir
            </label>
          </div>
        )}

        {!usingSaved && (
          <div className="mt-4">
            <AddressFields value={shipping} onChange={setShipping} />
            <label className="text-ink-soft mt-4 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="accent-flame-500 size-4"
                checked={saveAddress}
                onChange={(event) => setSaveAddress(event.target.checked)}
              />
              Bu adresi hesabıma kaydet
            </label>
          </div>
        )}
      </section>

      <section className="panel px-5 py-5">
        <h2 className="text-xl">Fatura adresi</h2>
        <label className="text-ink-soft mt-3 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="accent-flame-500 size-4"
            checked={billingSame}
            onChange={(event) => setBillingSame(event.target.checked)}
          />
          Teslimat adresiyle aynı
        </label>

        {!billingSame && (
          <div className="mt-4">
            <AddressFields value={billing} onChange={setBilling} />
          </div>
        )}
      </section>

      <section className="panel px-5 py-5">
        <h2 className="text-xl">Sipariş notu</h2>
        <textarea
          rows={3}
          className="field mt-3 resize-y"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Teslim tarihi, Pantone kodu, özel istek…"
        />
      </section>

      <section className="panel px-5 py-5">
        <label className="text-ink-soft flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="accent-flame-500 mt-0.5 size-4"
            checked={accepted}
            onChange={(event) => setAccepted(event.target.checked)}
          />
          <span>
            {termsHref ? (
              <>
                <Link href={termsHref} target="_blank" className="text-flame-600 underline">
                  Mesafeli satış sözleşmesini
                </Link>{" "}
                okudum, onaylıyorum.
              </>
            ) : (
              "Sipariş koşullarını okudum, onaylıyorum."
            )}
          </span>
        </label>

        <p className="text-ink-muted mt-3 text-sm">
          Kişiye özel üretim olduğu için baskı öncesi onayınızı alıyoruz. Onayınızdan sonra
          tasarım değişikliği yapılamaz.
        </p>

        {error && (
          <p className="border-flame-100 bg-flame-50 text-flame-700 mt-4 rounded-[6px] border px-3 py-2 text-sm">
            {error}
          </p>
        )}

        <button
          type="button"
          className="btn btn-primary mt-4 w-full"
          disabled={pending}
          onClick={submit}
        >
          {pending ? "Sipariş oluşturuluyor…" : "Siparişi ver"}
        </button>
      </section>
    </div>
  );
}

function AddressFields({
  value,
  onChange,
}: {
  value: AddressDraft;
  onChange: (next: AddressDraft) => void;
}) {
  function set<K extends keyof AddressDraft>(key: K, next: string) {
    onChange({ ...value, [key]: next });
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="field-label">Adres başlığı</label>
          <input
            className="field"
            value={value.title}
            onChange={(event) => set("title", event.target.value)}
            placeholder="Merkez ofis"
          />
        </div>
        <div>
          <label className="field-label">Alıcı</label>
          <input
            className="field"
            value={value.recipient}
            onChange={(event) => set("recipient", event.target.value)}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="field-label">Telefon</label>
          <input
            className="field spec"
            value={value.phone}
            onChange={(event) => set("phone", event.target.value)}
            placeholder="0555 000 00 00"
          />
        </div>
        <div>
          <label className="field-label">İl</label>
          <input
            className="field"
            value={value.city}
            onChange={(event) => set("city", event.target.value)}
          />
        </div>
        <div>
          <label className="field-label">İlçe</label>
          <input
            className="field"
            value={value.district}
            onChange={(event) => set("district", event.target.value)}
          />
        </div>
      </div>

      <div>
        <label className="field-label">Açık adres</label>
        <textarea
          rows={3}
          className="field resize-y"
          value={value.line}
          onChange={(event) => set("line", event.target.value)}
        />
      </div>

      <div className="max-w-40">
        <label className="field-label">Posta kodu</label>
        <input
          className="field spec"
          value={value.postCode}
          onChange={(event) => set("postCode", event.target.value)}
        />
      </div>
    </div>
  );
}
