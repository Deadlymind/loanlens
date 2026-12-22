import type { LoanSpec, Schedule } from "./engine";
import { buildSchedule, periodicRate } from "./engine";
import { solveAmount, solveTerm } from "./solve";

export type Aim =
  /** The smallest extra with every payment that gets there, in minor units. 0: the loan is over by then anyway. */
  | { ok: true; extra: number; schedule: Schedule }
  /** Not even paying off everything at once gets there. `earliest` is the first date that can be reached. */
  | { ok: false; earliest: string };

/**
 * "I want to be free of it by…": the smallest extra per payment, to the cent, with which the last
 * payment falls on or before `by`. A higher extra can never end a loan later, so halving the range
 * again and again finds the exact amount.
 */
export function extraToFinishBy(spec: LoanSpec, by: string): Aim {
  const withExtra = (extraPerPeriod: number) => buildSchedule({ ...spec, extraPerPeriod });
  const ends = (schedule: Schedule) => (schedule.neverEnds ? "9999" : schedule.rows[schedule.rows.length - 1].date);

  const none = withExtra(0);
  if (ends(none) <= by) return { ok: true, extra: 0, schedule: none };
  const all = withExtra(spec.principal);
  if (ends(all) > by) return { ok: false, earliest: ends(all) };

  let low = 0;
  let high = spec.principal;
  let best = all;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    const tried = withExtra(middle);
    if (ends(tried) <= by) {
      high = middle;
      best = tried;
    } else low = middle;
  }
  return { ok: true, extra: high, schedule: best };
}

export interface Affordable {
  /** What is left for an extra once the regular payment is made. Negative: the payment is higher than that. */
  extra: number;
  /** The loan with that extra, or null when nothing is left over. */
  schedule: Schedule | null;
  /** The fewest payments of this size that repay the loan, or null when they never do. */
  periods: number | null;
  /** The largest loan these payments repay in the same time. */
  amount: number;
}

/** "I can pay…": what a payment of this size is good for, three ways. `regular` is the payment of the loan as it is. */
export function whatPays(spec: LoanSpec, payment: number, regular: number, longest: number): Affordable {
  const i = periodicRate(spec.annualRate, spec.frequency, spec.compounding);
  const extra = payment - regular;
  return {
    extra,
    schedule: extra >= 0 ? buildSchedule({ ...spec, extraPerPeriod: extra }) : null,
    periods: solveTerm(spec.principal, payment, i, spec.type, spec.interestOnlyPeriods, longest),
    amount: payment > 0 ? solveAmount(payment, i, spec.periods, spec.type, spec.interestOnlyPeriods) : 0,
  };
}
