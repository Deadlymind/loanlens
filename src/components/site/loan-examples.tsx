"use client";

import { useMemo } from "react";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import type { ScheduleRow } from "@/lib/loan/engine";
import { describeMonths, fewerPayments, makeFormatter, paymentCount } from "@/lib/loan/format";
import type { Summary } from "@/lib/loan/scenario";

// The server calculates the loans. Only the small illustrated subset crosses
// this boundary, so language changes never rerun the amortization engine.
function useExampleFormat() {
  const lang = useLocale();
  return useMemo(() => makeFormatter("USD", lang === "en" ? "en-US" : lang), [lang]);
}

const ledgerRow = "figures grid grid-cols-[2.5rem_1fr_1fr_1fr] border-t px-3 py-2";

export function ExampleCard({ summary, shown, last }: { summary: Summary; shown: ScheduleRow[]; last: ScheduleRow }) {
  const fmt = useExampleFormat();
  return (
    <div
      className="min-w-0 rounded-3xl border bg-card p-5 shadow-xl shadow-black/5 sm:p-6 dark:shadow-black/40"
      role="img"
      aria-label={t("Example: {amount} at 6% over 30 years has a monthly payment of {payment}", { amount: fmt.money(summary.principal), payment: fmt.money(summary.payment) })}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs tracking-wide text-muted-foreground uppercase">{t("Example · {amount} · 6% · 30 years", { amount: fmt.moneyRounded(summary.principal) })}</p>
          <p className="figures mt-1 text-4xl font-semibold tracking-tight text-brand">{fmt.money(summary.payment)}</p>
          <p className="text-sm text-muted-foreground">per month, principal and interest</p>
        </div>
        <div className="text-end text-sm">
          <p className="text-muted-foreground">Total interest</p>
          <p className="figures font-medium">{fmt.money(summary.totalInterest)}</p>
        </div>
      </div>
      <div className="mt-5 overflow-x-auto rounded-xl border text-[13px] [&>div]:min-w-[24rem]">
        <div className="grid grid-cols-[2.5rem_1fr_1fr_1fr] bg-muted px-3 py-2 text-xs font-medium text-muted-foreground">
          <span>#</span>
          <span className="text-end">Principal</span>
          <span className="text-end">Interest</span>
          <span className="text-end">Balance</span>
        </div>
        {shown.map((row) => (
          <div key={row.n} className={ledgerRow}>
            <span className="text-muted-foreground">{row.n}</span>
            <span className="text-end">{fmt.money(row.principal)}</span>
            <span className="text-end">{fmt.money(row.interest)}</span>
            <span className="text-end">{fmt.money(row.balance)}</span>
          </div>
        ))}
        <div className="border-t px-3 py-1 text-center text-muted-foreground">⋮</div>
        <div className={ledgerRow}>
          <span className="text-muted-foreground">{last.n}</span>
          <span className="text-end">{fmt.money(last.principal)}</span>
          <span className="text-end">{fmt.money(last.interest)}</span>
          <span className="text-end">{fmt.money(last.balance)}</span>
        </div>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        {t("The last payment is {payment}: adjusted so the balance ends at exactly {zero}.", { payment: fmt.money(last.payment), zero: fmt.money(0) })}
      </p>
    </div>
  );
}

export function ExampleSavings({ summary, extra }: { summary: Summary; extra: number }) {
  const fmt = useExampleFormat();
  const saved = summary.saved!;
  const amount = fmt.moneyRounded(100_00);
  return (
    <section className="border-y bg-paper">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_1.1fr] lg:items-center">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t("What an extra {amount} a month does", { amount })}</h2>
          <p className="mt-3 text-muted-foreground">
            {t("The same example loan, with {amount} added to every payment. LoanLens runs both schedules and shows the difference, so you can read the effect of any extra payment plan straight off the page.", { amount })}
          </p>
          <p className="mt-3 text-sm text-muted-foreground">This is an arithmetic illustration, not a suggestion. Whether extra payments suit a real loan depends on its terms.</p>
        </div>
        <dl className="grid gap-3 sm:grid-cols-3">
          {[
            { label: "Paid off sooner by", value: describeMonths(saved.months), note: fewerPayments(saved.periods) },
            { label: "Interest saved", value: fmt.moneyRounded(saved.interest), note: t("{amount} instead of {original}", { amount: fmt.moneyRounded(summary.totalInterest), original: fmt.moneyRounded(saved.baseInterest) }) },
            { label: "Extra paid in", value: fmt.moneyRounded(extra), note: t("over {payments}", { payments: paymentCount(summary.periods) }) },
          ].map((item) => (
            <div key={item.label} className="rounded-2xl border bg-card p-5">
              <dt className="text-sm text-muted-foreground">{item.label}</dt>
              <dd className="mt-1 font-heading text-2xl [overflow-wrap:anywhere] font-semibold">{item.value}</dd>
              <dd className="mt-1 text-xs text-muted-foreground">{item.note}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export function ReferenceRow({ label, summary, termYears }: { label: string; summary: Summary; termYears: number }) {
  const fmt = useExampleFormat();
  return (
    <tr className="border-b last:border-0">
      <th scope="row" className="px-4 py-3 text-start font-normal text-muted-foreground">
        {t(label, { amount: fmt.number(summary.loanAmount / 100), rate: fmt.percent(summary.rate), years: describeMonths(termYears * 12) })}
      </th>
      <td className="figures px-4 py-3 text-end font-medium whitespace-nowrap">
        {fmt.number(summary.payment / 100, 2, 2)}
        {summary.laterPayment !== null && <span className="text-muted-foreground"> → {fmt.number(summary.laterPayment / 100, 2, 2)}</span>}
      </td>
    </tr>
  );
}
