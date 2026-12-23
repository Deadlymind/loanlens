"use client";

import { useMemo, useState } from "react";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { ArrowRight, CalendarCheck, Info, PiggyBank } from "lucide-react";
import { rollupByYear, type Schedule, type ScheduleRow } from "@/lib/loan/engine";
import { FREQUENCY_LABELS, describeMonths, describePeriods, fewerPayments, paymentCount, termWithPayments, type Formatter } from "@/lib/loan/format";
import type { Resolved } from "@/lib/loan/scenario";
import { ChartCard, DataTable, LineChart, StackedBars, type ChartSeries, type XTick } from "./charts";
import { Explain, Segmented } from "./fields";

const PRINCIPAL = "var(--series-1)";
const INTEREST = "var(--series-2)";
const EXTRA = "var(--series-3)";

// Interpolate React nodes so amounts keep their emphasis in any word order.
function sentence(template: string, values: Record<string, string | number>) {
  return template.split(/(\{\w+\})/).map((part, i) => {
    const key = part.slice(1, -1);
    if (!part.startsWith("{") || !Object.hasOwn(values, key)) return part;
    return key === "frequency" ? values[key] : <bdi className="figures font-semibold text-foreground" key={i}>{values[key]}</bdi>;
  });
}

function Stat({ label, value, detail, explain }: { label: string; value: string; detail?: string; explain?: React.ReactNode }) {
  return (
    <div className="@container rounded-xl border bg-card p-4">
      <dt className="flex items-center gap-1 text-[13px] text-muted-foreground">
        {label}
        {explain}
      </dt>
      {/* A large sum stays inside of its card on a small phone: the figures take their size from the card. */}
      <dd className="figures mt-1 text-[clamp(14px,13.5cqw,1.25rem)] font-semibold tracking-tight sm:text-[22px]">{value}</dd>
      {detail && <dd translate="no" className="mt-0.5 text-xs text-muted-foreground">{detail}</dd>}
    </div>
  );
}

/** Tick marks at the first point of each calendar year, or of each month on short loans. */
function timeTicks(dates: string[], fmt: Formatter): XTick[] {
  const years: XTick[] = [];
  dates.forEach((date, index) => {
    if (index > 0 && date.slice(0, 4) !== dates[index - 1].slice(0, 4)) years.push({ index, label: date.slice(0, 4) });
  });
  if (years.length >= 3) return years;
  const months: XTick[] = [];
  dates.forEach((date, index) => {
    if (index === 0 || date.slice(0, 7) !== dates[index - 1].slice(0, 7)) months.push({ index, label: fmt.monthYear(date) });
  });
  return months;
}

function cumulativeInterest(schedule: Schedule): number[] {
  let total = 0;
  return schedule.rows.map((row) => (total += row.interest));
}

const pad = <T,>(values: T[], length: number): (T | null)[] => Array.from({ length }, (_, i) => (i < values.length ? values[i] : null));

/** The last value of each calendar year. */
function yearEnd(rows: ScheduleRow[], pick: (row: ScheduleRow, index: number) => number): Map<number, number> {
  const out = new Map<number, number>();
  rows.forEach((row, index) => out.set(Number(row.date.slice(0, 4)), pick(row, index)));
  return out;
}

export function Overview({ resolved, fmt }: { resolved: Resolved; fmt: Formatter }) {
  const lang = useLocale();
  const { summary: s, scenario, schedule, base } = resolved;
  const frequency = FREQUENCY_LABELS[scenario.frequency];
  const hasExtras = s.saved !== null;
  const [barMode, setBarMode] = useState<"auto" | "year" | "period">("auto");
  const barsByYear = barMode === "auto" ? schedule.rows.length > 48 : barMode === "year";

  const charts = useMemo(() => {
    const longest = base.rows.length >= schedule.rows.length ? base : schedule;
    const dates = [scenario.startDate, ...longest.rows.map((row) => row.date)];
    const length = dates.length;
    const ticks = timeTicks(dates, fmt);
    const pointLabels = dates.map((date, index) => (index === 0 ? t("{date} · start", { date: fmt.date(date) }) : t("{date} · payment {number}", { date: fmt.date(date), number: index })));

    const balance: ChartSeries[] = [
      { key: "balance", label: hasExtras ? "With extra payments" : "Balance", color: PRINCIPAL, values: pad([s.principal, ...schedule.rows.map((r) => r.balance)], length) },
    ];
    const cumulative: ChartSeries[] = [
      { key: "interest", label: hasExtras ? "With extra payments" : "Interest paid so far", color: INTEREST, values: pad([0, ...cumulativeInterest(schedule)], length) },
    ];
    if (hasExtras) {
      balance.push({ key: "base", label: "Without extra payments", color: PRINCIPAL, reference: true, values: pad([s.principal, ...base.rows.map((r) => r.balance)], length) });
      cumulative.push({ key: "base", label: "Without extra payments", color: INTEREST, reference: true, values: pad([0, ...cumulativeInterest(base)], length) });
    }

    // Year-end tables
    const years = rollupByYear(longest.rows).map((y) => y.year);
    const balanceNow = yearEnd(schedule.rows, (row) => row.balance);
    const balanceBase = yearEnd(base.rows, (row) => row.balance);
    const runNow = cumulativeInterest(schedule);
    const runBase = cumulativeInterest(base);
    const interestNow = yearEnd(schedule.rows, (_, i) => runNow[i]);
    const interestBase = yearEnd(base.rows, (_, i) => runBase[i]);
    const yearRows = (now: Map<number, number>, reference: Map<number, number>, afterEnd: number) =>
      years.map((year) => {
        const cells = [String(year), fmt.money(now.get(year) ?? afterEnd)];
        if (hasExtras) cells.push(fmt.money(reference.get(year) ?? afterEnd));
        return cells;
      });

    return {
      ticks,
      pointLabels,
      balance,
      cumulative,
      balanceTable: yearRows(balanceNow, balanceBase, 0),
      cumulativeTable: yearRows(interestNow, interestBase, schedule.totals.interest),
    };
  }, [resolved, fmt, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const bars = useMemo(() => {
    const anyExtra = schedule.totals.extra > 0;
    const groups = barsByYear
      ? rollupByYear(schedule.rows).map((y) => ({ label: String(y.year), tick: String(y.year), principal: y.principal, interest: y.interest, extra: y.extra }))
      : schedule.rows.map((row) => ({ label: t("{date} · payment {number}", { date: fmt.date(row.date), number: row.n }), tick: row.date, principal: row.principal, interest: row.interest, extra: row.extra }));
    const series: ChartSeries[] = [{ key: "principal", label: "Principal", color: PRINCIPAL, values: groups.map((g) => g.principal) }];
    if (anyExtra) series.push({ key: "extra", label: "Extra payments", color: EXTRA, values: groups.map((g) => g.extra) });
    series.push({ key: "interest", label: "Interest", color: INTEREST, values: groups.map((g) => g.interest) });
    const ticks: XTick[] = barsByYear ? groups.map((g, index) => ({ index, label: g.tick })) : timeTicks(groups.map((g) => g.tick), fmt);
    const table = groups.map((g) => {
      const cells = [g.label, fmt.money(g.principal)];
      if (anyExtra) cells.push(fmt.money(g.extra));
      cells.push(fmt.money(g.interest), fmt.money(g.principal + g.extra + g.interest));
      return cells;
    });
    const headers = [barsByYear ? "Year" : "Payment", "Principal", ...(anyExtra ? ["Extra payments"] : []), "Interest", "Total"];
    return { series, labels: groups.map((g) => g.label), ticks, table, headers };
  }, [schedule, barsByYear, fmt, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const paymentLabel =
    scenario.type === "fixedPrincipal" ? `First payment` : scenario.type === "interestOnly" && s.laterPayment !== null ? `Interest-only payment` : `Payment`;
  const charges = [
    { label: "Principal and interest", value: s.payment },
    { label: "Recurring loan fee", value: s.feePerPeriod },
    { label: "Property tax", value: s.taxPerPeriod },
    { label: "Insurance", value: s.insurancePerPeriod },
    { label: "Other charges", value: s.otherPerPeriod },
  ].filter((c, index) => index === 0 || c.value > 0);

  // With an interest-only start, the payment that was entered is the one after that period, not the first one.
  const solvedPayment = scenario.type === "interestOnly" && s.laterPayment !== null ? s.laterPayment : s.payment;
  const payment = fmt.money(solvedPayment);
  const per = t(frequency.per);
  let solvedLine: React.ReactNode = null;
  if (resolved.solved.kind === "amount") {
    const amount = fmt.money(s.loanAmount);
    solvedLine = resolved.solved.price === null
      ? sentence(t("A payment of {payment} {frequency} repays a loan of up to {amount}."), { payment, frequency: per, amount })
      : sentence(t("A payment of {payment} {frequency} repays a loan of up to {amount}, which with your down payment is a price of {price}."), {
          payment, frequency: per, amount, price: fmt.money(resolved.solved.price),
        });
  } else if (resolved.solved.kind === "term") {
    solvedLine = sentence(t("Paying {payment} {frequency} repays the loan in {term}."), {
      payment, frequency: per, term: termWithPayments(s.scheduledPeriods, scenario.frequency),
    });
  } else if (resolved.solved.kind === "rate") {
    solvedLine = sentence(t("These figures correspond to an annual interest rate of {rate}."), { rate: fmt.percent(s.rate, 3, 3) });
  }

  return (
    <div className="space-y-5">
      <section className="overflow-hidden rounded-2xl border bg-card" aria-label="Payment">
        <div className="grid gap-6 p-5 sm:p-6 md:grid-cols-[1fr_auto] md:items-end">
          <div>
            <p translate="no" className="text-sm text-muted-foreground">
              {paymentLabel === "Payment" ? t(`Payment ${frequency.per}`) : t("{label} {frequency}", { label: t(paymentLabel), frequency: per })}
            </p>
            <p className="figures mt-1 text-4xl font-semibold tracking-tight text-brand sm:text-5xl" data-testid="payment">
              {fmt.money(s.payment)}
            </p>
            <p translate="no" className="mt-2 text-[13px] text-muted-foreground">
              {scenario.type === "interestOnly" && s.laterPayment !== null
                ? sentence(t("Then {payment} {frequency} once principal repayments start (payment {number})."), {
                    payment: fmt.money(s.laterPayment), frequency: per, number: resolved.spec.interestOnlyPeriods + 1,
                  })
                : scenario.type === "fixedPrincipal" && s.laterPayment !== null
                  ? sentence(t("Falling each period to {payment} for the last payment."), { payment: fmt.money(s.laterPayment) })
                  : sentence(t("Principal and interest. Final payment: {payment}."), { payment: fmt.money(s.finalPayment) })}
            </p>
          </div>
          {charges.length > 1 && (
            <dl className="min-w-60 space-y-1 text-sm">
              {charges.map((c) => (
                <div key={c.label} className="flex justify-between gap-6">
                  <dt className="text-muted-foreground">{c.label}</dt>
                  <dd className="figures">{fmt.money(c.value)}</dd>
                </div>
              ))}
              <div className="flex justify-between gap-6 border-t pt-1.5 font-medium">
                <dt translate="no">{t("{label} {frequency}", { label: t("Total"), frequency: per })}</dt>
                <dd className="figures" data-testid="outlay">
                  {fmt.money(s.outlayPerPeriod)}
                </dd>
              </div>
            </dl>
          )}
        </div>
        {solvedLine && (
          <p className="flex items-start gap-2 border-t bg-brand-soft/60 px-5 py-3 text-sm sm:px-6" data-testid="solved">
            <ArrowRight className="mt-0.5 size-4 shrink-0 text-brand" />
            <span translate="no">{solvedLine}</span>
          </p>
        )}
      </section>

      <dl className="grid grid-cols-2 gap-3 xl:grid-cols-3">
        <Stat label="Total interest" value={fmt.money(s.totalInterest)} detail={t("on {amount} borrowed", { amount: fmt.money(s.principal) })} />
        <Stat
          label="Total cost"
          value={fmt.money(s.totalCost)}
          detail={s.totalFees > 0 ? t("amount + interest + {fees} fees", { fees: fmt.money(s.totalFees) }) : t("amount borrowed + interest")}
          explain={<Explain label="the total cost">Everything paid because of the loan: the amount borrowed, all the interest, and any up-front or recurring loan fees. Property tax, insurance and other charges are not included.</Explain>}
        />
        <Stat label="Payoff date" value={fmt.date(s.payoffDate)} detail={t("{payments} over {duration}", { payments: paymentCount(s.periods), duration: describePeriods(s.periods, scenario.frequency) })} />
        <Stat
          label="Interest to principal"
          value={fmt.percent(s.interestRatio * 100, 1, 1)}
          detail={t("{interest} of interest for every {amount} borrowed", { interest: fmt.number(s.interestRatio, 2, 2), amount: fmt.number(1, 2, 2) })}
          explain={<Explain label="the interest-to-principal ratio">Total interest divided by the amount borrowed. 100% means the interest adds up to as much as the loan itself.</Explain>}
        />
        <Stat
          label="Effective annual cost (estimate)"
          value={s.effective ? fmt.percent(s.effective.effective, 3, 3) : "n/a"}
          detail={s.effective ? t("{rate} as a nominal yearly rate", { rate: fmt.percent(s.effective.nominal, 3, 3) }) : undefined}
          explain={
            <Explain label="the effective annual cost">
              An estimate of the yearly cost of the loan with its fees folded in. It is the rate per period at which every payment and loan fee is worth exactly the money you
              receive (the amount borrowed minus up-front fees), compounded over a year. The nominal figure is the same rate multiplied by the payments in a year instead.
              Periods are treated as equal in length, and tax, insurance and other charges are left out. A lender&apos;s official APR or comparison rate follows local rules
              and may differ.
            </Explain>
          }
        />
        {s.totalCharges > 0 ? (
          <Stat label="Tax, insurance and other" value={fmt.money(s.totalCharges)} detail={t("over the life of the loan, on top of the total cost")} />
        ) : (
          <Stat label="Fees" value={fmt.money(s.totalFees)} detail={s.upfrontFee > 0 ? t(scenario.financeFee ? "{amount} up front, added to the loan" : "{amount} up front", { amount: fmt.money(s.upfrontFee) }) : t("up-front and recurring loan fees")} />
        )}
      </dl>

      {s.saved && (
        <section className="grid gap-3 rounded-2xl border border-brand/25 bg-brand-soft/50 p-5 sm:grid-cols-2" aria-label="Effect of extra payments">
          <div className="flex gap-3">
            <CalendarCheck className="mt-0.5 size-5 shrink-0 text-brand" />
            <div>
              <p className="text-[13px] text-muted-foreground">Time saved by extra payments</p>
              <p className="text-lg font-semibold" translate="no" data-testid="time-saved">
                {s.saved.periods > 0 ? (s.saved.months > 0 ? describeMonths(s.saved.months) : paymentCount(s.saved.periods)) : t("None")}
              </p>
              <p translate="no" className="text-xs text-muted-foreground">
                {s.saved.periods === 0 ? t("Payoff date") + " · " + fmt.date(s.payoffDate) : t("{fewer}: done {payoff} instead of {original}", {
                  fewer: fewerPayments(s.saved.periods), payoff: fmt.date(s.payoffDate), original: fmt.date(s.saved.basePayoffDate),
                })}
              </p>
            </div>
          </div>
          <div className="flex gap-3">
            <PiggyBank className="mt-0.5 size-5 shrink-0 text-brand" />
            <div>
              <p className="text-[13px] text-muted-foreground">Interest saved</p>
              <p className="figures text-lg font-semibold" data-testid="interest-saved">
                {fmt.money(s.saved.interest)}
              </p>
              <p translate="no" className="text-xs text-muted-foreground">
                {t("{interest} instead of {original}, after {extras} of extra payments", {
                  interest: fmt.money(s.totalInterest), original: fmt.money(s.saved.baseInterest), extras: fmt.money(schedule.totals.extra),
                })}
              </p>
            </div>
          </div>
        </section>
      )}

      {schedule.rateEvents.length > 0 && (
        <section className="rounded-2xl border bg-card p-4 sm:p-5" aria-label="Rate changes">
          <h3 className="text-base font-semibold">What each rate change does</h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[34rem] text-sm">
              <thead className="text-xs text-muted-foreground">
                <tr className="border-b">
                  <th scope="col" className="py-2 pr-3 text-left font-medium">First payment at new rate</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Rate</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Payment before</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Payment after</th>
                  <th scope="col" className="py-2 pl-3 text-right font-medium">Change</th>
                </tr>
              </thead>
              <tbody>
                {schedule.rateEvents.map((event) => {
                  const delta = event.toPayment - event.fromPayment;
                  return (
                    <tr key={event.period} className="border-b last:border-0">
                      <th scope="row" className="py-2 pr-3 text-left font-normal">
                        <span translate="no">{t("{date} · payment {number}", { date: fmt.date(event.paymentDate), number: event.period })}</span>
                      </th>
                      <td className="figures px-3 py-2 text-right whitespace-nowrap">
                        {fmt.percent(event.fromRate)} → {fmt.percent(event.toRate)}
                      </td>
                      <td className="figures px-3 py-2 text-right">{fmt.money(event.fromPayment)}</td>
                      <td className="figures px-3 py-2 text-right">{fmt.money(event.toPayment)}</td>
                      <td className="figures py-2 pl-3 text-right">
                        {delta > 0 ? "+" : delta < 0 ? "−" : ""}
                        {fmt.money(Math.abs(delta))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {resolved.notes.map((note) => (
        <p key={note} className="flex items-start gap-2 rounded-xl border bg-muted/40 px-4 py-3 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" /> {note}
        </p>
      ))}

      <ChartCard
        title="Balance over time"
        description="What is still owed after each payment."
        chart={<LineChart label="Line chart of the loan balance after each payment" series={charts.balance} pointLabels={charts.pointLabels} xTicks={charts.ticks} format={fmt.money} formatAxis={fmt.moneyCompact} />}
        table={<DataTable caption="Balance at the end of each year" headers={["Year", hasExtras ? "Balance with extra payments" : "Balance at year end", ...(hasExtras ? ["Without extra payments"] : [])]} rows={charts.balanceTable} />}
      />
      <ChartCard
        title="Principal and interest"
        description={barsByYear ? "How each year's payments split between paying down the loan and paying interest." : "How each payment splits between paying down the loan and paying interest."}
        controls={
          <Segmented
            label="Group payments"
            size="sm"
            className="w-auto"
            value={barsByYear ? "year" : "period"}
            onChange={setBarMode}
            options={[
              { value: "year", label: "By year" },
              { value: "period", label: "By payment" },
            ]}
          />
        }
        chart={<StackedBars label="Stacked bar chart of principal and interest" series={bars.series} pointLabels={bars.labels} xTicks={bars.ticks} format={fmt.money} formatAxis={fmt.moneyCompact} />}
        table={<DataTable caption="Principal and interest" headers={bars.headers} rows={bars.table} />}
      />
      <ChartCard
        title="Cumulative interest"
        description="Total interest paid up to each point in the loan."
        chart={<LineChart label="Line chart of total interest paid so far" series={charts.cumulative} pointLabels={charts.pointLabels} xTicks={charts.ticks} format={fmt.money} formatAxis={fmt.moneyCompact} />}
        table={<DataTable caption="Interest paid by the end of each year" headers={["Year", hasExtras ? "Interest so far, with extra payments" : "Interest paid so far", ...(hasExtras ? ["Without extra payments"] : [])]} rows={charts.cumulativeTable} />}
      />
    </div>
  );
}
