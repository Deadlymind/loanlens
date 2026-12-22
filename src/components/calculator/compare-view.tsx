"use client";

import { useMemo } from "react";
import { t } from "@/i18n";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { addMonths } from "@/lib/loan/dates";
import { FREQUENCY_LABELS, describePeriods, type Formatter } from "@/lib/loan/format";
import { MAX_SCENARIOS, type Resolved, type Unresolved } from "@/lib/loan/scenario";
import { cn } from "@/lib/utils";
import { ChartCard, DataTable, LineChart, type ChartSeries } from "./charts";

const COLORS = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)"];
const TYPE_LABEL = { standard: "Standard", interestOnly: "Interest-only, then level", fixedPrincipal: "Fixed principal" } as const;

interface Line {
  label: string;
  /** Text shown for a scenario. */
  text: (r: Resolved) => string;
  /** A number to subtract when showing the difference from the first scenario. */
  number?: (r: Resolved) => number;
  /** How to print a difference. */
  delta?: (difference: number) => string;
}

export function CompareView({
  items,
  fmt,
  active,
  onSelect,
  onAdd,
}: {
  items: (Resolved | Unresolved)[];
  fmt: Formatter;
  active: number;
  onSelect: (index: number) => void;
  onAdd: () => void;
}) {
  const points = " " + t("pts");
  const signedMoney = (d: number) => `${d > 0 ? "+" : "−"}${fmt.money(Math.abs(d))}`;
  const signed = (unit: string, digits = 0) => (d: number) => `${d > 0 ? "+" : "−"}${fmt.number(Math.abs(d), digits, digits)}${unit}`;

  const groups: { title: string; lines: Line[] }[] = [
    {
      title: "Inputs",
      lines: [
        { label: "Loan amount", text: (r) => fmt.money(r.summary.loanAmount), number: (r) => r.summary.loanAmount, delta: signedMoney },
        { label: "Interest rate", text: (r) => fmt.percent(r.summary.rate, 3), number: (r) => r.summary.rate, delta: signed(points, 3) },
        { label: "Term", text: (r) => describePeriods(r.summary.scheduledPeriods, r.scenario.frequency) },
        { label: "Payment frequency", text: (r) => FREQUENCY_LABELS[r.scenario.frequency].label },
        { label: "Repayment type", text: (r) => TYPE_LABEL[r.scenario.type] },
        { label: "Extra payments", text: (r) => fmt.money(r.schedule.totals.extra), number: (r) => r.schedule.totals.extra, delta: signedMoney },
      ],
    },
    {
      title: "Results",
      lines: [
        { label: "Payment", text: (r) => fmt.money(r.summary.payment), number: (r) => r.summary.payment, delta: signedMoney },
        { label: "Payment with fees and charges", text: (r) => fmt.money(r.summary.outlayPerPeriod), number: (r) => r.summary.outlayPerPeriod, delta: signedMoney },
        { label: "Total interest", text: (r) => fmt.money(r.summary.totalInterest), number: (r) => r.summary.totalInterest, delta: signedMoney },
        { label: "Fees", text: (r) => fmt.money(r.summary.totalFees), number: (r) => r.summary.totalFees, delta: signedMoney },
        { label: "Total cost", text: (r) => fmt.money(r.summary.totalCost), number: (r) => r.summary.totalCost, delta: signedMoney },
        { label: "Payoff date", text: (r) => fmt.date(r.summary.payoffDate) },
        { label: "Number of payments", text: (r) => String(r.summary.periods), number: (r) => r.summary.periods, delta: signed("") },
        { label: "Interest to principal", text: (r) => fmt.percent(r.summary.interestRatio * 100, 1, 1), number: (r) => r.summary.interestRatio * 100, delta: signed(points, 1) },
        {
          label: "Effective annual cost (estimate)",
          text: (r) => (r.summary.effective ? fmt.percent(r.summary.effective.effective, 3, 3) : "n/a"),
          number: (r) => r.summary.effective?.effective ?? Number.NaN,
          delta: signed(points, 3),
        },
      ],
    },
  ];

  const first = items[0];
  const chart = useMemo(() => {
    const good = items.filter((item): item is Resolved => item.ok);
    if (good.length === 0) return null;
    // Balance at each anniversary of the start date, so loans with different payment frequencies share an axis.
    const sample = (r: Resolved) => {
      const out: number[] = [r.summary.principal];
      let index = 0;
      for (let year = 1; year <= 61; year++) {
        const limit = addMonths(r.scenario.startDate, year * 12);
        while (index < r.schedule.rows.length && r.schedule.rows[index].date <= limit) index++;
        out.push(index === 0 ? r.summary.principal : r.schedule.rows[index - 1].balance);
        if (index >= r.schedule.rows.length) break;
      }
      return out;
    };
    const samples = good.map(sample);
    const length = Math.max(...samples.map((s) => s.length));
    const series: ChartSeries[] = good.map((r, i) => ({
      key: r.scenario.id,
      label: r.scenario.name,
      scenarioName: true,
      color: COLORS[items.indexOf(r)] ?? COLORS[i],
      values: Array.from({ length }, (_, k) => (k < samples[i].length ? samples[i][k] : null)),
    }));
    const labels = Array.from({ length }, (_, k) => (k === 0 ? "Start" : `After ${k} year${k === 1 ? "" : "s"}`));
    const ticks = labels.map((_, index) => ({ index, label: String(index) })).filter((t) => t.index > 0);
    const table = labels.map((label, k) => [label, ...series.map((s) => (s.values[k] === null ? "paid off" : fmt.money(s.values[k] as number)))]);
    return { series, labels, ticks, table, headers: ["Time since start", ...series.map((s) => s.label)] };
  }, [items, fmt]);

  if (items.length < 2) {
    return (
      <section className="rounded-2xl border border-dashed bg-card p-8 text-center">
        <h3 className="text-lg font-semibold">{`Compare up to ${MAX_SCENARIOS} scenarios`}</h3>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          Add a second scenario to see two loans side by side: a different rate, a shorter term, extra payments, or another payment frequency. Each new scenario starts as a
          copy of the one you are looking at.
        </p>
        <Button className="mt-5 bg-brand text-brand-foreground hover:bg-brand/90" onClick={onAdd}>
          <Plus /> Add a scenario
        </Button>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border bg-card" aria-label="Scenario comparison">
        <div className="overflow-x-auto">
          <table className="w-full text-sm" style={{ minWidth: `${12 + items.length * 11}rem` }}>
            <caption className="sr-only">Scenarios side by side. Differences from the first scenario are shown under each value.</caption>
            <thead>
              <tr className="border-b">
                <td className="w-48 px-4 py-3 text-xs text-muted-foreground">Differences are measured against <bdi translate="no">{first.scenario.name}</bdi>.</td>
                {items.map((item, index) => (
                  <th key={item.scenario.id} scope="col" className="px-4 py-3 text-right align-bottom">
                    <button
                      type="button"
                      onClick={() => onSelect(index)}
                      className={cn(
                        "inline-flex items-center gap-2 rounded-md px-1.5 py-1 font-semibold outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
                        index === active && "underline decoration-brand decoration-2 underline-offset-4",
                      )}
                      title="Edit this scenario"
                    >
                      <span className="size-2.5 rounded-[3px]" style={{ background: COLORS[index] }} />
                      <bdi translate="no">{item.scenario.name}</bdi>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            {groups.map((group) => (
              <tbody key={group.title}>
                <tr className="border-b bg-muted/50">
                  <th scope="colgroup" colSpan={items.length + 1} className="px-4 py-1.5 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    {group.title}
                  </th>
                </tr>
                {group.lines.map((line) => {
                  const baseText = first.ok ? line.text(first) : null;
                  const baseNumber = first.ok && line.number ? line.number(first) : null;
                  return (
                    <tr key={line.label} className="border-b last:border-0">
                      <th scope="row" className="px-4 py-2.5 text-left font-normal text-muted-foreground">
                        {line.label}
                      </th>
                      {items.map((item, index) => {
                        if (!item.ok) {
                          return (
                            <td key={item.scenario.id} className="px-4 py-2.5 text-right text-muted-foreground">
                              –
                            </td>
                          );
                        }
                        const text = line.text(item);
                        const differs = index > 0 && baseText !== null && text !== baseText;
                        const difference = line.number && baseNumber !== null ? line.number(item) - baseNumber : Number.NaN;
                        return (
                          <td key={item.scenario.id} className={cn("px-4 py-2.5 text-right align-top", differs && "bg-brand-soft/60")} data-differs={differs || undefined}>
                            <div className="figures font-medium">{text}</div>
                            {differs && line.delta && Number.isFinite(difference) && difference !== 0 && (
                              <div dir="auto" translate="no" className="figures text-xs text-muted-foreground">{line.delta(difference)}</div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
        </div>
        {items.some((item) => !item.ok) && <p className="border-t px-4 py-3 text-xs text-muted-foreground">A scenario shown as – has inputs that cannot be calculated yet. Open it to see why.</p>}
        <div className="flex items-center justify-between gap-3 border-t px-4 py-3">
          <p className="text-xs text-muted-foreground">Shaded cells differ from <bdi translate="no">{first.scenario.name}</bdi>. The comparison describes the numbers only; it does not rank the scenarios.</p>
          {items.length < MAX_SCENARIOS && (
            <Button variant="outline" size="sm" onClick={onAdd}>
              <Plus /> Add a scenario
            </Button>
          )}
        </div>
      </section>
      {chart && (
        <ChartCard
          title="Balance, scenario by scenario"
          description="What is still owed at each anniversary of the start date. The horizontal axis is years since the start."
          chart={<LineChart label="Line chart comparing the balance of each scenario over time" series={chart.series} pointLabels={chart.labels} xTicks={chart.ticks} format={fmt.money} formatAxis={fmt.moneyCompact} />}
          table={<DataTable caption="Balance of each scenario by year" headers={chart.headers} rows={chart.table} scenarioColumns />}
        />
      )}
    </div>
  );
}
