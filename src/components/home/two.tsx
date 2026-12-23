"use client";
import Link from "next/link";
import { type ReactNode, useMemo, useState } from "react";
import { t } from "@/i18n";
import { wayTo } from "@/lib/desk";
import { type Basics, loanFrom, longerThan, work } from "@/lib/home";
import { describePeriods, type Formatter } from "@/lib/loan/format";
import { profileOf } from "@/lib/loan/mountain";
import type { Resolved, Scenario } from "@/lib/loan/scenario";
import { useLocale } from "@/use-locale";
import { Choice } from "../fields";
import { acrossPercent, Drawing, frameOf, Rock } from "../landscape";
import { Signed } from "../signed";

type Pair = "term" | "rate" | "type";

/** The loan from above and the same loan with one thing changed. */
function pairOf(basics: Basics, pair: Pair): [Scenario, Scenario] {
  const { rate, years } = basics;
  // Without extra payments, so that only one thing differs and each loan runs to its own end.
  const first: Scenario = { ...loanFrom({ ...basics, extra: 0 }), id: "first", name: "" };
  const other = (change: Partial<Basics>, more: Partial<Scenario> = {}): Scenario => ({ ...loanFrom({ ...basics, extra: 0, ...change }), id: "second", slot: 1, name: "", ...more });
  if (pair === "term") return [first, other({ years: years > 1.5 ? Math.max(1, Math.round((years * 2) / 3)) : years / 2 })];
  // Without interest there is nothing to take away: then the other loan costs a point.
  if (pair === "rate") return [first, other({ rate: rate > 0 ? Math.max(0, Math.round((rate - 1) * 1000) / 1000) : 1 })];
  return [first, other({}, { type: "fixedPrincipal" })];
}

export function Two({ basics, fmt }: { basics: Basics; fmt: Formatter }) {
  useLocale();
  const [pair, setPair] = useState<Pair>("term");
  const loans = useMemo(() => pairOf(basics, pair), [basics, pair]);
  const [one, other] = useMemo(() => loans.map((loan) => work(loan, fmt.digits)) as [Resolved, Resolved], [loans, fmt.digits]);
  const profiles = useMemo(() => [one, other].map((loan) => profileOf(loan.schedule, loan.summary.principal, loan.scenario.startDate)), [one, other]);
  const frame = useMemo(() => frameOf(profiles), [profiles]);
  const names: [string, string] =
    pair === "term"
      ? [describePeriods(one.summary.scheduledPeriods, "monthly"), describePeriods(other.summary.scheduledPeriods, "monthly")]
      : pair === "rate"
        ? [fmt.percent(one.summary.rate), fmt.percent(other.summary.rate)]
        : [t("Equal payments"), t("Equal repayments")];
  // The higher one stands behind.
  const order = profiles[0].top >= profiles[1].top ? [0, 1] : [1, 0];
  const less = one.summary.totalInterest - other.summary.totalInterest;
  const more = other.summary.payment - one.summary.payment;
  const rows: { name: string; values: [string, string]; difference: ReactNode }[] = [
    { name: t("First payment"), values: [fmt.money(one.summary.payment), fmt.money(other.summary.payment)], difference: signed(more, fmt) },
    { name: t("Last payment"), values: [fmt.monthYear(one.summary.payoffDate), fmt.monthYear(other.summary.payoffDate)], difference: "" },
    { name: t("Interest"), values: [fmt.money(one.summary.totalInterest), fmt.money(other.summary.totalInterest)], difference: signed(-less, fmt) },
  ];

  return (
    <section className="two" data-long={longerThan(11, ...[one, other].flatMap(({ summary }) => [fmt.money(summary.payment), fmt.money(summary.totalInterest)])) ? "" : undefined}>
      <div className="two-words">
        <h2>Two loans, two mountains</h2>
        <p>The same loan twice, with one thing changed and no extra payments.</p>
        <Choice
          label={t("What is different")}
          hideLabel
          value={pair}
          onChange={setPair}
          options={[
            { value: "term", label: t("The time") },
            { value: "rate", label: t("The rate") },
            { value: "type", label: t("The way it is repaid") },
          ]}
        />
        <p className="two-result">
          <strong>{t("{second} instead of {first}.", { first: names[0], second: names[1] })}</strong>{" "}
          {more === 0 ? t("The first payment is the same.") : more > 0 ? t("The first payment is {amount} higher.", { amount: fmt.money(more) }) : t("The first payment is {amount} lower.", { amount: fmt.money(-more) })}{" "}
          {less === 0 ? t("The interest is the same.") : less > 0 ? t("The interest is {amount} lower in all.", { amount: fmt.money(less) }) : t("The interest is {amount} higher in all.", { amount: fmt.money(-less) })}
        </p>
        <table role="table">
          <thead role="rowgroup">
            <tr role="row">
              <td role="cell" />
              {[...names, t("Difference")].map((name, index) => (
                <th key={index} role="columnheader" scope="col">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody role="rowgroup">
            {rows.map((row) => (
              <tr key={row.name} role="row">
                <th role="rowheader" scope="row">
                  {row.name}
                </th>
                {[...row.values, row.difference].map((value, index) => (
                  <td key={index} role="cell">
                    {value}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <Link className="linklike" href={wayTo({ loans, currency: fmt.currency, format: "auto" })}>
          Compare these two in the calculator
        </Link>
      </div>
      <div className="two-picture">
        <div className="two-land">
          <Drawing label={t("Two loans as two mountains, {first} and {second}", { first: names[0], second: names[1] })}>
            {order.map((index, place) => (
              <Rock key={index} profile={profiles[index]} frame={frame} frequency="monthly" tone={place === 0 ? "back" : "near"} cap />
            ))}
          </Drawing>
        </div>
        <div className="two-ground">
          {order.map((index) => (
            <span key={index} className="two-end" style={{ left: `${acrossPercent(profiles[index].days[profiles[index].days.length - 1], frame)}%` }}>
              {names[index]}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

const signed = (minor: number, fmt: Formatter) => (minor === 0 ? fmt.money(0) : <Signed of={minor}>{fmt.money(Math.abs(minor))}</Signed>);
