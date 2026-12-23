import type { LoanSpec, ScheduleRow } from "./engine";
import { extrasOf, newId, type Resolved, type Scenario } from "./scenario";

/** The next payment of a loan that is already being paid back. "" before its first payment is made, when it is over, and while today is not known. */
export function nextPayment(rows: readonly ScheduleRow[], today: string): string {
  if (!today || rows[0].date >= today) return "";
  return rows.find((row) => row.date >= today)?.date ?? "";
}

/**
 * Another extra with each payment. Nobody can pay it for payments that lie behind them: on a running loan it counts
 * from the `next` payment on, and what was paid until then stays in the loan as it was. An extra that is still to
 * begin keeps its day.
 */
export function newExtra(loan: Scenario, extraPeriod: number, next: string): Partial<Scenario> {
  if (!next || loan.extraFrom >= next) return { extraPeriod };
  const earlier = loan.extraFrom ? loan.extraEarlier : [];
  const paid = loan.extraPeriod > 0 || loan.extraAnnual > 0 || earlier.length > 0;
  return { extraPeriod, extraFrom: next, extraEarlier: paid ? [...earlier, { id: newId(), date: loan.extraFrom || loan.startDate, amount: loan.extraPeriod }] : [] };
}

/**
 * The extra of the loan itself is changed by hand. The first one on a running loan begins with the `next` payment.
 * Any other keeps the day it began, also when somebody empties the field to write a new amount.
 */
export function changedExtra(loan: Scenario, extraPeriod: number, next: string): Partial<Scenario> {
  if (!next || loan.extraFrom) return { extraPeriod };
  if (loan.extraPeriod > 0) return extraPeriod > 0 ? { extraPeriod } : { extraPeriod, extraFrom: loan.startDate };
  return newExtra(loan, extraPeriod, next);
}

/** The loan as the schedule takes it, with other extras. */
export const specWith = ({ spec, scenario, digits }: Resolved, extras: Partial<Scenario>): LoanSpec => ({ ...spec, ...extrasOf({ ...scenario, ...extras }, digits) });
