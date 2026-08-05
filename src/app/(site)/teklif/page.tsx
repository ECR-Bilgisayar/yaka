import { QuoteForm } from "./quote-form";

export const metadata = {
  title: "Teklif İste",
  description: "Yüksek adetli ve özel yaka ipi siparişleriniz için fiyat teklifi alın.",
};

export default function QuotePage() {
  return (
    <div className="shell max-w-2xl py-12">
      <h1 className="text-3xl font-bold">Teklif iste</h1>
      <p className="text-ink-soft mt-2">
        Adet, ürün tipi ve isteklerinizi yazın; size özel fiyat çıkarıp dönelim.
      </p>

      <div className="panel mt-6 px-5 py-5">
        <QuoteForm />
      </div>
    </div>
  );
}
