"use client";
import { Plus } from "lucide-react";
import type { CSSProperties } from "react";
import { t } from "@/i18n";
import { removeLoan } from "@/lib/desk";
import { describePeriods, type Formatter } from "@/lib/loan/format";
import { MAX_SCENARIOS, type Resolved, type Scenario, type Unresolved } from "@/lib/loan/scenario";
import { each, nameOf } from "@/lib/say";
import { once } from "../once";
import { Signed } from "../signed";
import type { DeskState } from "./use-desk";

interface Line {
  name: string;
  /** The figure as it is written, and the number behind it to tell the difference. */
  show: (one: Resolved) => string;
  value?: (one: Resolved) => number | null;
  unit?: "money" | "percent";
}

/** Also a last payment that repays most of the loan. The few cents by which others differ are not worth a word. */
const highest = ({ summary }: Resolved): number => (summary.finalPayment > summary.payments.most * 1.5 ? summary.finalPayment : summary.payments.most);

const lines = (fmt: Formatter, loans: readonly Resolved[]): Line[] => [
  { name: t("Loan amount"), show: (one) => fmt.money(one.summary.loanAmount), value: (one) => one.summary.loanAmount, unit: "money" },
  { name: t("Interest rate"), show: (one) => fmt.percent(one.summary.rate), value: (one) => one.summary.rate, unit: "percent" },
  { name: t("Term"), show: (one) => describePeriods(one.summary.scheduledPeriods, one.scenario.frequency) },
  { name: loans.some(({ summary }) => summary.payments.least !== summary.payments.most) ? t("First payment") : t("Payment"), show: (one) => each(fmt.money(one.summary.payment), one), value: (one) => one.summary.payment, unit: "money" },
  ...(loans.some((one) => highest(one) > one.summary.payment) ? [{ name: t("Highest payment"), show: (one: Resolved) => fmt.money(highest(one)), value: highest, unit: "money" as const }] : []),
  { name: t("With fees, charges and extras"), show: (one) => fmt.money(one.summary.outlayPerPeriod + one.spec.extraPerPeriod), value: (one) => one.summary.outlayPerPeriod + one.spec.extraPerPeriod, unit: "money" },
  { name: t("Last payment"), show: (one) => fmt.date(one.summary.payoffDate) },
  { name: t("Interest"), show: (one) => fmt.money(one.summary.totalInterest), value: (one) => one.summary.totalInterest, unit: "money" },
  { name: t("Fees"), show: (one) => fmt.money(one.summary.totalFees), value: (one) => one.summary.totalFees, unit: "money" },
  { name: t("Total cost"), show: (one) => fmt.money(one.summary.totalCost), value: (one) => one.summary.totalCost, unit: "money" },
  { name: t("Effective annual cost (estimate)"), show: (one) => (one.summary.effective ? fmt.percent(one.summary.effective.effective) : t("Not known")), value: (one) => one.summary.effective?.effective ?? null, unit: "percent" },
];

/** What a second loan could differ in, for a start. */
function variants(loan: Scenario, resolved: Resolved | null, fmt: Formatter): { label: string; patch: Partial<Scenario> }[] {
  const found: { label: string; patch: Partial<Scenario> }[] = [];
  const years = loan.termYears;
  if (loan.solve !== "term" && years > 5) found.push({ label: t("In {time}", { time: describePeriods((years - 5) * 12, "monthly") }), patch: { termYears: years - 5, termMonths: 0 } });
  const rate = resolved?.summary.rate ?? loan.rate;
  if (loan.solve !== "rate" && rate >= 1) found.push({ label: t("At {rate}", { rate: fmt.percent(Math.round((rate - 1) * 1000) / 1000) }), patch: { rate: Math.round((rate - 1) * 1000) / 1000 } });
  if (loan.type === "standard") found.push({ label: t("With equal repayments"), patch: { type: "fixedPrincipal" } });
  if (loan.extraPeriod > 0) found.push({ label: t("Without the extra"), patch: { extraPeriod: 0, extraFrom: "", extraEarlier: [] } });
  return found.slice(0, 4);
}

/** The loans of the desk side by side. Every figure says how far it is from the first loan. */
export function Compare({ state, results, resolved, fmt }: { state: DeskState; results: readonly (Resolved | Unresolved)[]; resolved: Resolved; fmt: Formatter }) {
  const { desk, change, addCopy, show, undoable } = state;
  const first = results[0];
  const full = desk.loans.length >= MAX_SCENARIOS;
  const rows = lines(fmt, results.filter((one): one is Resolved => one.ok));
  const difference = (line: Line, one: Resolved | Unresolved) => {
    if (!line.value || !first.ok || !one.ok || one === first) return null;
    const [mine, theirs] = [line.value(one), line.value(first)];
    if (mine === null || theirs === null) return null;
    const gap = mine - theirs;
    if (Math.abs(gap) < 0.0005) return null;
    return (
      <small>
        <Signed of={gap}>{line.unit === "percent" ? fmt.percent(Math.abs(gap)) : fmt.money(Math.abs(gap))}</Signed>
      </small>
    );
  };
  return (
    <div className="compare">
      {desk.loans.length > 1 ? (
        <div className="wide-table" role="region" tabIndex={0} aria-label={t("The loans side by side")}>
          <table role="table" style={{ "--loans": desk.loans.length } as CSSProperties}>
            <thead role="rowgroup">
              <tr role="row">
                <td role="cell" />
                {desk.loans.map((loan, index) => (
                  <th key={loan.id} role="columnheader" scope="col">
                    <button type="button" className="linklike" dir="auto" aria-pressed={index === desk.active} data-user-content={loan.name ? "" : undefined} onClick={() => show(index)}>
                      {nameOf(loan)}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody role="rowgroup">
              {rows.map((line) => (
                <tr key={line.name} role="row">
                  <th role="rowheader" scope="row">
                    {line.name}
                  </th>
                  {results.map((one, index) => (
                    <td key={desk.loans[index].id} role="cell" data-front={index === desk.active ? "" : undefined}>
                      {one.ok ? line.show(one) : t("Does not work out")}
                      {difference(line, one)}
                    </td>
                  ))}
                </tr>
              ))}
              <tr role="row">
                <th role="rowheader" scope="row">
                  <span className="sr-only">{t("Remove")}</span>
                </th>
                {desk.loans.map((loan, index) => (
                  <td key={loan.id} role="cell" data-front={index === desk.active ? "" : undefined}>
                    <button
                      type="button"
                      className="linklike"
                      aria-label={t("Remove {name}", { name: nameOf(loan) })}
                      onClick={once(() => {
                        change((now) => removeLoan(now, index));
                        undoable(t("{name} was removed", { name: nameOf(loan) }));
                      })}
                    >
                      {t("Remove")}
                    </button>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      ) : null}
      {full ? (
        <p className="aside">{t("Four loans are the most that fit side by side.")}</p>
      ) : (
        <div className="add-loan">
          <p>{desk.loans.length > 1 ? t("Put another one beside them, like this loan but:") : t("One loan is on the desk. Put a second one beside it, like this one but:")}</p>
          <div className="add-ways">
            {variants(state.loan, resolved, fmt).map((one) => (
              <button key={one.label} type="button" className="quiet is-take" onClick={once(() => addCopy(one.patch))}>
                <Plus size={18} aria-hidden="true" />
                {one.label}
              </button>
            ))}
            <button type="button" className="quiet is-take" onClick={once(() => addCopy())}>
              <Plus size={18} aria-hidden="true" />
              {t("As a copy to change")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
