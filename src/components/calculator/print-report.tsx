import { rtl, t as translate } from "@/i18n";
import { useLocale } from "@/use-locale";
import { isIsoDate } from "@/lib/loan/dates";
import { rollupByYear } from "@/lib/loan/engine";
import { rowTotalPaid, summaryPairs } from "@/lib/loan/export";
import type { Formatter } from "@/lib/loan/format";
import type { Resolved } from "@/lib/loan/scenario";

const th = "border-b border-black/40 px-1.5 py-1 text-end font-semibold first:text-start";
const td = "border-b border-black/10 px-1.5 py-0.5 text-end first:text-start";

/** A plain, paper-friendly report. Rendered only while printing. */
export function PrintReport({ resolved, fmt, printedOn }: { resolved: Resolved; fmt: Formatter; printedOn: string }) {
  const lang = useLocale();
  const { schedule, scenario } = resolved;
  const pairs = summaryPairs(resolved).filter((pair) => pair.label !== "Note" && pair.label !== "Scenario");
  const years = rollupByYear(schedule.rows);
  const charges = (r: { fee: number; tax: number; insurance: number; other: number }) => r.fee + r.tax + r.insurance + r.other;
  const t = schedule.totals;
  return (
    <div className="hidden text-[10.5px] leading-snug text-black print:block [overflow-wrap:anywhere] [&_table]:text-[9px] [&_th]:hyphens-auto" data-testid="print-report" data-export="" lang={lang} dir={rtl() ? "rtl" : "ltr"}>
      <header className="mb-4 flex items-end justify-between border-b-2 border-black pb-2">
        <div>
          <p className="text-[9px] tracking-widest uppercase">{translate("LoanLens · loan report")}</p>
          <h1 dir="auto" translate="no" className="text-2xl font-semibold">{scenario.name}</h1>
        </div>
        <p>{translate("Prepared {date}", { date: printedOn })}</p>
      </header>

      <h2 className="mb-1 text-sm font-semibold">{translate("Summary")}</h2>
      <dl className="mb-5 grid grid-cols-2 gap-x-8">
        {pairs.map((pair) => (
          <div key={pair.label} className="flex justify-between gap-4 border-b border-black/10 py-0.5">
            <dt>{translate(pair.label)}</dt>
            <dd dir="auto" className="figures text-end">
              {pair.label === "Rate changes"
                ? resolved.spec.rateChanges.map((change) => `${fmt.date(change.date)} · ${fmt.percent(change.rate, 5)}`).join(" / ")
                : pair.label === "Interest per 1.00 of principal" ? fmt.number(resolved.summary.interestRatio, 4, 4)
                : pair.minor !== undefined ? fmt.money(pair.minor) : pair.rate !== undefined ? fmt.number(pair.rate, 3)
                : pair.text && isIsoDate(pair.text) ? fmt.date(pair.text) : pair.text}
            </dd>
          </div>
        ))}
      </dl>

      <h2 className="mb-1 text-sm font-semibold">{translate("By year")}</h2>
      <table className="figures mb-5 w-full border-collapse">
        <thead>
          <tr>
            {["Year", "Payments", "Payment", "Principal", "Interest", "Extra", "Fees and charges", "Balance"].map((label) => (
              <th key={label} className={th}>{translate(label)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {years.map((y) => (
            <tr key={y.year}>
              <td className={td}>{y.year}</td>
              <td className={td}>{y.count}</td>
              <td className={td}>{fmt.money(y.payments)}</td>
              <td className={td}>{fmt.money(y.principal)}</td>
              <td className={td}>{fmt.money(y.interest)}</td>
              <td className={td}>{fmt.money(y.extra)}</td>
              <td className={td}>{fmt.money(charges(y))}</td>
              <td className={td}>{fmt.money(y.balance)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2 className="mb-1 text-sm font-semibold" style={{ breakBefore: "page" }}>
        {translate("Amortization schedule")}
      </h2>
      <table className="figures w-full border-collapse">
        <thead>
          <tr>
            {["#", "Date", "Rate", "Payment", "Principal", "Interest", "Extra", "Fees and charges", "Total paid", "Balance"].map((label) => (
              <th key={label} className={th}>{translate(label)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {schedule.rows.map((row) => (
            <tr key={row.n} style={{ breakInside: "avoid" }}>
              <td className={td}>{row.n}</td>
              <td className={td}>{fmt.date(row.date)}</td>
              <td className={td}>{fmt.percent(row.rate)}</td>
              <td className={td}>{fmt.money(row.payment)}</td>
              <td className={td}>{fmt.money(row.principal)}</td>
              <td className={td}>{fmt.money(row.interest)}</td>
              <td className={td}>{fmt.money(row.extra)}</td>
              <td className={td}>{fmt.money(charges(row))}</td>
              <td className={td}>{fmt.money(rowTotalPaid(row))}</td>
              <td className={td}>{fmt.money(row.balance)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="font-semibold">
            <td className={td}>{translate("Total")}</td>
            <td className={td} />
            <td className={td} />
            <td className={td}>{fmt.money(t.payments)}</td>
            <td className={td}>{fmt.money(t.principal)}</td>
            <td className={td}>{fmt.money(t.interest)}</td>
            <td className={td}>{fmt.money(t.extra)}</td>
            <td className={td}>{fmt.money(charges(t))}</td>
            <td className={td}>{fmt.money(rowTotalPaid({ ...t, payment: t.payments }))}</td>
            <td className={td}>{fmt.money(0)}</td>
          </tr>
        </tfoot>
      </table>

      <p className="mt-4 border-t border-black/40 pt-2 text-[9.5px]">
        {translate("Estimates for illustration only. This report is not financial advice, an offer of credit or a lender's quote.")}
        {" "}{translate("Amounts are rounded half up to the nearest minor unit each period; a real loan may round, date and charge things differently.")}
      </p>
    </div>
  );
}
