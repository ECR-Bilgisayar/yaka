import Link from "next/link";

import { formatKurus } from "@/lib/money";
import { loadReport } from "@/lib/report-data";
import {
  PERIOD_PRESETS,
  QUOTE_STATUS_LABEL,
  changePercent,
  resolvePeriod,
  share,
  type Breakdown,
} from "@/lib/reports";
import { SalesChart } from "./_components/sales-chart";

export const metadata = { title: "Raporlar" };

type Search = { donem?: string; bas?: string; bit?: string };

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const params = await searchParams;
  const period = resolvePeriod(params);
  const report = await loadReport(period);
  const { sales } = report;

  const query = new URLSearchParams(
    period.preset === "ozel"
      ? { donem: "ozel", bas: period.from, bit: period.to }
      : { donem: period.preset },
  ).toString();

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Raporlar</h1>
          <p className="text-ink-muted mt-1 text-sm">
            {period.label} · ödemesi alınan siparişler, ödeme gününe göre
          </p>
        </div>
        <a
          href={`/yonetim/raporlar/csv?${query}`}
          className="btn btn-ghost px-3 py-2 text-sm"
        >
          Excel&apos;e aktar (CSV)
        </a>
      </header>

      {/* dönem seçimi */}
      <div className="flex flex-wrap items-center gap-2">
        {Object.entries(PERIOD_PRESETS).map(([key, label]) => (
          <Link
            key={key}
            href={`/yonetim/raporlar?donem=${key}`}
            aria-current={period.preset === key ? "page" : undefined}
            className={`rounded-[6px] border px-3 py-1.5 text-sm transition-colors ${
              period.preset === key
                ? "border-ink bg-ink text-paper"
                : "border-line text-ink-soft hover:border-ink-muted"
            }`}
          >
            {label}
          </Link>
        ))}
        <form
          className="flex flex-wrap items-center gap-2"
          action="/yonetim/raporlar"
        >
          <input type="hidden" name="donem" value="ozel" />
          <input
            type="date"
            name="bas"
            defaultValue={period.from}
            aria-label="Başlangıç"
            className="field w-auto py-1.5 text-sm"
          />
          <span className="text-ink-muted text-sm">–</span>
          <input
            type="date"
            name="bit"
            defaultValue={period.to}
            aria-label="Bitiş"
            className="field w-auto py-1.5 text-sm"
          />
          <button
            type="submit"
            className={`btn px-3 py-1.5 text-sm ${period.preset === "ozel" ? "btn-ink" : "btn-ghost"}`}
          >
            Uygula
          </button>
        </form>
      </div>

      {/* özet */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Satış (KDV dahil)"
          value={formatKurus(sales.gross)}
          change={changePercent(sales.gross, report.previous.gross)}
          previous={formatKurus(report.previous.gross)}
        />
        <Stat
          label="Sipariş"
          value={String(sales.orders)}
          change={changePercent(sales.orders, report.previous.orders)}
          previous={String(report.previous.orders)}
        />
        <Stat label="Ortalama sipariş" value={formatKurus(sales.average)} />
        <Stat
          label="KDV hariç"
          value={formatKurus(sales.net)}
          note={`KDV ${formatKurus(sales.tax)}`}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <MiniStat
          label="Ödeme bekleyen"
          value={`${report.pending.orders} sipariş · ${formatKurus(report.pending.gross)}`}
          href="/yonetim/siparisler?durum=AWAITING_PAYMENT"
        />
        <MiniStat
          label="Verilen sipariş"
          value={`${report.created} sipariş`}
          hint="Dönemde oluşturulan, ödenmiş ya da ödenmemiş"
        />
        <MiniStat
          label="İptal"
          value={`${report.cancelled.orders} sipariş · ${formatKurus(report.cancelled.gross)}`}
        />
      </div>

      {/* zaman içinde satış */}
      <section className="panel px-4 py-4">
        <h2 className="text-base font-semibold">
          {period.granularity === "month" ? "Aylık" : "Günlük"} satış
        </h2>
        <p className="text-ink-muted mb-6 text-xs">
          KDV dahil, ödeme gününe göre
        </p>
        <SalesChart buckets={sales.series} />
        <details className="mt-4">
          <summary className="text-ink-soft cursor-pointer text-sm">
            Tablo olarak göster
          </summary>
          <table className="mt-3 w-full max-w-md text-sm">
            <thead className="text-ink-muted text-left text-xs uppercase">
              <tr>
                <th className="py-1.5 font-medium">Dönem</th>
                <th className="py-1.5 text-right font-medium">Sipariş</th>
                <th className="py-1.5 text-right font-medium">Satış</th>
              </tr>
            </thead>
            <tbody>
              {sales.series.map((bucket) => (
                <tr key={bucket.key} className="border-line-soft border-t">
                  <td className="py-1.5">{bucket.label}</td>
                  <td className="spec py-1.5 text-right">{bucket.orders}</td>
                  <td className="spec py-1.5 text-right">
                    {formatKurus(bucket.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </section>

      {/* ürünler */}
      <section className="panel overflow-hidden">
        <h2 className="border-line border-b px-4 py-3 text-base font-semibold">
          Ürünler{" "}
          <span className="text-ink-muted spec text-sm font-normal">
            · toplam {sales.units.toLocaleString("tr-TR")} adet
          </span>
        </h2>
        {sales.byProduct.length === 0 ? (
          <Empty />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="text-ink-muted border-line border-b text-left text-xs uppercase">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Ürün</th>
                  <th className="px-4 py-2.5 text-right font-medium">
                    Sipariş
                  </th>
                  <th className="px-4 py-2.5 text-right font-medium">Adet</th>
                  <th className="px-4 py-2.5 text-right font-medium">
                    Tutar (KDV hariç)
                  </th>
                  <th className="w-40 px-4 py-2.5 font-medium">Pay</th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  const total = sales.byProduct.reduce(
                    (sum, row) => sum + row.total,
                    0,
                  );
                  return sales.byProduct.map((row) => (
                    <tr
                      key={row.productId}
                      className="border-line-soft border-b last:border-0"
                    >
                      <td className="px-4 py-3">{row.name}</td>
                      <td className="spec px-4 py-3 text-right">
                        {row.orders}
                      </td>
                      <td className="spec px-4 py-3 text-right">
                        {row.quantity.toLocaleString("tr-TR")}
                      </td>
                      <td className="spec px-4 py-3 text-right">
                        {formatKurus(row.total)}
                      </td>
                      <td className="px-4 py-3">
                        <ShareBar percent={share(row.total, total)} />
                      </td>
                    </tr>
                  ));
                })()}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* müşteri ve kanal dağılımları */}
      <div className="grid gap-4 lg:grid-cols-3">
        <BreakdownPanel title="Müşteri tipi" rows={sales.byCustomerType} />
        <BreakdownPanel title="Ödeme yöntemi" rows={sales.byPaymentMethod} />
        <BreakdownPanel title="Sipariş kaynağı" rows={sales.bySource} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="panel overflow-hidden">
          <h2 className="border-line border-b px-4 py-3 text-base font-semibold">
            En çok alan müşteriler
          </h2>
          {sales.topCustomers.length === 0 ? (
            <Empty />
          ) : (
            <ol className="divide-line-soft divide-y text-sm">
              {sales.topCustomers.map((customer, index) => (
                <li
                  key={customer.key}
                  className="flex items-baseline gap-3 px-4 py-2.5"
                >
                  <span className="text-ink-muted spec w-5 text-right text-xs">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    {customer.name}
                  </span>
                  <span className="text-ink-muted text-xs">
                    {customer.orders} sipariş
                  </span>
                  <span className="spec w-28 text-right">
                    {formatKurus(customer.total)}
                  </span>
                </li>
              ))}
            </ol>
          )}
          <p className="text-ink-muted border-line-soft border-t px-4 py-3 text-xs">
            Alan üye: {report.customers.buyers} · ilk kez alan{" "}
            {report.customers.new} · tekrar alan {report.customers.returning}
          </p>
        </section>

        <section className="panel overflow-hidden">
          <h2 className="border-line border-b px-4 py-3 text-base font-semibold">
            Teklif talepleri
          </h2>
          <div className="grid grid-cols-3 gap-3 px-4 py-4">
            <Figure label="Gelen" value={String(report.quotes.total)} />
            <Figure
              label="Siparişe dönen"
              value={String(report.quotes.converted)}
            />
            <Figure
              label="Dönüşüm"
              value={
                report.quotes.total ? pct(report.quotes.conversionRate) : "—"
              }
            />
          </div>
          <ul className="divide-line-soft border-line-soft divide-y border-t text-sm">
            {Object.entries(report.quotes.byStatus).map(([status, count]) => (
              <li key={status} className="flex justify-between px-4 py-2">
                <span className="text-ink-soft">
                  {
                    QUOTE_STATUS_LABEL[
                      status as keyof typeof QUOTE_STATUS_LABEL
                    ]
                  }
                </span>
                <span className="spec">{count}</span>
              </li>
            ))}
          </ul>
          <p className="text-ink-muted border-line-soft border-t px-4 py-3 text-xs">
            Dönemde gelen talepler, bugünkü durumlarıyla. Sonuçlananlar arasında
            dönüşüm:{" "}
            {report.quotes.converted + report.quotes.byStatus.LOST > 0
              ? pct(report.quotes.closedConversionRate)
              : "—"}{" "}
            · hâlâ açık: {report.quotes.open}
          </p>
        </section>
      </div>

      {/* sepet hatırlatma */}
      <section className="panel overflow-hidden">
        <h2 className="border-line border-b px-4 py-3 text-base font-semibold">
          Sepet hatırlatma
        </h2>
        {report.reminders.sent + report.reminders.failed === 0 ? (
          <p className="text-ink-muted px-4 py-8 text-center text-sm">
            Bu dönemde hatırlatma gönderilmedi.{" "}
            <Link href="/yonetim/ayarlar" className="text-flame-600 underline">
              Ayarlar › Sepet hatırlatma
            </Link>
          </p>
        ) : (
          <>
            <div className="grid gap-4 px-4 py-4 sm:grid-cols-2 lg:grid-cols-4">
              <Figure
                label="Gönderilen"
                value={String(report.reminders.sent)}
                hint={`Hatırlatılan sepetler: ${formatKurus(report.reminders.cartValue)}`}
              />
              <Figure
                label="Sepetine dönen"
                value={String(report.reminders.clicked)}
                hint="E-postadaki bağlantıyla, kendi hesabıyla"
              />
              <Figure
                label="Siparişe dönen"
                value={String(report.reminders.ordered)}
                hint={`Dönüşüm ${pct(report.reminders.conversionRate)} · 7 gün içinde`}
              />
              <Figure
                label="Kazanılan satış"
                value={formatKurus(report.reminders.recovered)}
                hint={`${report.reminders.paid} siparişin ödemesi alındı`}
              />
            </div>
            <p className="text-ink-muted border-line-soft border-t px-4 py-3 text-xs">
              Dönemde gönderilen hatırlatmalar, bugünkü sonuçlarıyla.
              Hatırlatmadan sonraki 7 gün içinde verilen ilk sipariş
              hatırlatmaya yazılır; müşteri hatırlatma olmadan da dönecek
              olabilirdi, bu yüzden üst sınır olarak okuyun.
              {report.reminders.failed > 0 &&
                ` ${report.reminders.failed} e-posta gönderilemedi (sayılara dahil değil).`}
            </p>
          </>
        )}
      </section>

      {/* operasyon */}
      <section className="panel overflow-hidden">
        <h2 className="border-line border-b px-4 py-3 text-base font-semibold">
          Operasyon
        </h2>
        <div className="grid gap-4 px-4 py-4 sm:grid-cols-2 lg:grid-cols-4">
          <Figure
            label="Teslim edilen"
            value={String(report.fulfilment.delivered)}
            hint="Dönemde teslim edilen sipariş"
          />
          <Figure
            label="Ödemeden teslime"
            value={days(report.fulfilment.medianLeadDays)}
            hint="Ortanca süre"
          />
          <Figure
            label="Zamanında kargo"
            value={
              report.fulfilment.onTimeRate === null
                ? "—"
                : pct(report.fulfilment.onTimeRate)
            }
            hint={
              report.fulfilment.withPromise
                ? `${report.fulfilment.onTime} / ${report.fulfilment.withPromise} hedef tarihte kargoya verildi`
                : "Hedef tarihi olan sipariş yok (üretim süresi panelde girilince hesaplanır)"
            }
          />
          <Figure
            label="Baskı onayı süresi"
            value={days(report.proofs.medianApprovalDays)}
            hint={
              report.proofs.approved
                ? `${report.proofs.approved} onay · ${pct(report.proofs.revisionRate ?? 0)} revizyonlu`
                : "Dönemde onay yok"
            }
          />
        </div>
      </section>
    </div>
  );
}

function Stat({
  label,
  value,
  change,
  previous,
  note,
}: {
  label: string;
  value: string;
  change?: number | null;
  previous?: string;
  note?: string;
}) {
  return (
    <div className="panel px-4 py-4">
      <p className="text-ink-muted text-xs font-medium tracking-wide uppercase">
        {label}
      </p>
      <p className="spec text-ink mt-2 text-2xl font-bold">{value}</p>
      {previous !== undefined && (
        <p className="text-ink-muted mt-1 text-xs">
          {change === null || change === undefined ? (
            "Önceki dönemde yok"
          ) : (
            <>
              <span
                className={change >= 0 ? "text-sage-600" : "text-flame-700"}
              >
                {change >= 0 ? "▲" : "▼"} %
                {Math.abs(change).toLocaleString("tr-TR")}
              </span>{" "}
              önceki dönem: {previous}
            </>
          )}
        </p>
      )}
      {note && <p className="text-ink-muted mt-1 text-xs">{note}</p>}
    </div>
  );
}

function MiniStat({
  label,
  value,
  href,
  hint,
}: {
  label: string;
  value: string;
  href?: string;
  hint?: string;
}) {
  const content = (
    <>
      <p className="text-ink-muted text-xs">{label}</p>
      <p className="spec mt-1 text-sm font-medium">{value}</p>
      {hint && <p className="text-ink-muted mt-0.5 text-[11px]">{hint}</p>}
    </>
  );
  return href ? (
    <Link
      href={href}
      className="panel hover:border-flame-500 block px-4 py-3 transition-colors"
    >
      {content}
    </Link>
  ) : (
    <div className="panel px-4 py-3">{content}</div>
  );
}

function BreakdownPanel({ title, rows }: { title: string; rows: Breakdown[] }) {
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  return (
    <section className="panel overflow-hidden">
      <h2 className="border-line border-b px-4 py-3 text-base font-semibold">
        {title}
      </h2>
      {rows.length === 0 ? (
        <Empty />
      ) : (
        <ul className="space-y-3 px-4 py-4 text-sm">
          {rows.map((row) => (
            <li key={row.key}>
              <div className="flex items-baseline justify-between gap-2">
                <span>{row.label}</span>
                <span className="spec">{formatKurus(row.total)}</span>
              </div>
              <div className="mt-1.5 flex items-center gap-2">
                <ShareBar percent={share(row.total, total)} />
                <span className="text-ink-muted w-16 shrink-0 text-right text-xs">
                  {row.orders} sipariş
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ShareBar({ percent }: { percent: number }) {
  return (
    <div className="flex flex-1 items-center gap-2">
      <div className="bg-paper-sunken h-2 flex-1 overflow-hidden rounded-full">
        <div
          className="bg-flame-500 h-full rounded-full"
          style={{ width: `${percent}%` }}
        />
      </div>
      <span className="text-ink-soft spec w-12 text-right text-xs">
        %{percent.toLocaleString("tr-TR")}
      </span>
    </div>
  );
}

function Figure({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div>
      <p className="text-ink-muted text-xs">{label}</p>
      <p className="spec text-ink mt-1 text-xl font-bold">{value}</p>
      {hint && <p className="text-ink-muted mt-0.5 text-xs">{hint}</p>}
    </div>
  );
}

function Empty() {
  return (
    <p className="text-ink-muted px-4 py-8 text-center text-sm">
      Bu dönemde veri yok.
    </p>
  );
}

function days(value: number | null) {
  return value === null ? "—" : `${value.toLocaleString("tr-TR")} gün`;
}

function pct(value: number) {
  return `%${value.toLocaleString("tr-TR")}`;
}
