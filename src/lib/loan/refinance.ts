import { PERIODS_PER_YEAR } from "./dates";
import { buildSchedule, type LoanSpec, type Schedule } from "./engine";

export interface Switch {
  /** The new loan starts on the first payment date on or after this day. */
  from: string;
  /** Annual rate of the new loan in percent. */
  rate: number;
  /** Payments of the new loan, or null to keep the end of the old one. */
  periods: number | null;
  /** Everything the switch costs: the charge for leaving early and the fees of the new loan. */
  costs: number;
  /** Borrow the costs as well instead of paying them on the day. */
  addCosts: boolean;
}

export interface Refinance {
  /** The day of the switch, and how many payments of the old loan are made by then. */
  date: string;
  made: number;
  /** What is still owed on that day. */
  owed: number;
  spec: LoanSpec;
  next: Schedule;
  oldPayment: number;
  newPayment: number;
  /** Less paid in interest, fees and costs when both loans have run to their end. Negative: more. */
  saves: number;
  /** After how many payments the switch has paid for its costs, or null when it never does. */
  pays: { count: number; date: string } | null;
  /** When it falls behind again after that, as a longer loan can. */
  until: { count: number; date: string } | null;
}

/**
 * Does it pay to replace the rest of a loan by a new one, and from when?
 *
 * After each payment both ways are compared by what has been paid since the switch plus what is
 * still owed. What was repaid cancels out, so the difference is the interest and the fees saved so
 * far, less the costs of the switch. The switch has paid for itself with the first payment after
 * which that difference is no longer negative. Extra payments and recurring fees go on as before.
 */
export function refinance(spec: LoanSpec, base: Schedule, plan: Switch): Refinance | null {
  const found = plan.from <= spec.startDate ? -1 : base.rows.findIndex((row) => row.date >= plan.from);
  if (found < 0 && plan.from > spec.startDate) return null;
  const made = found + 1;
  const date = made ? base.rows[found].date : spec.startDate;
  const owed = made ? base.rows[found].balance : spec.principal;
  const rest = base.rows.slice(made);
  if (owed <= 0 || rest.length === 0) return null;

  const next: LoanSpec = {
    ...spec,
    principal: owed + (plan.addCosts ? plan.costs : 0),
    annualRate: plan.rate,
    periods: plan.periods ?? Math.max(1, spec.periods - made),
    type: "standard",
    interestOnlyPeriods: 0,
    startDate: date,
    fixedPayment: undefined,
    lumpSums: spec.lumpSums.filter((lump) => lump.date > date),
    rateChanges: [],
    keepPayment: false,
  };
  const schedule = buildSchedule(next);

  const spent = (rows: Schedule["rows"], index: number) => (index < rows.length ? rows[index].interest + rows[index].fee : 0);
  let ahead = -plan.costs;
  let pays: Refinance["pays"] = ahead >= 0 ? { count: 0, date } : null;
  let until: Refinance["until"] = null;
  const count = Math.max(rest.length, schedule.rows.length);
  for (let index = 0; index < count; index++) {
    ahead += spent(rest, index) - spent(schedule.rows, index);
    const day = (schedule.rows[index] ?? rest[index]).date;
    if (ahead >= 0) {
      // Behind and ahead again: only the last stretch counts.
      if (pays === null || until !== null) pays = { count: index + 1, date: day };
      until = null;
    } else if (pays !== null && until === null) until = { count: index + 1, date: day };
  }

  return { date, made, owed, spec: next, next: schedule, oldPayment: rest[0].payment, newPayment: schedule.rows[0].payment, saves: ahead, pays, until };
}

/** Payments as whole months, for "after 14 months". */
export const monthsOf = (count: number, spec: Pick<LoanSpec, "frequency">): number => Math.ceil((count * 12) / PERIODS_PER_YEAR[spec.frequency]);
