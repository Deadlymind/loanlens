import { PERIODS_PER_YEAR, type Frequency } from "./dates";
import { buildSchedule, type LoanSpec, type Schedule } from "./engine";
import { roundHalfUp } from "./money";

export type Lever = "rate" | "term" | "amount" | "extra" | "frequency" | "fees" | "interestOnly";

export interface Effect {
  lever: Lever;
  /** How far it was moved: points, years, percent, or minor units for the extra. */
  step: number;
  /** For `frequency`: how the loan would be paid instead. */
  frequency?: Frequency;
  /** Change of interest and fees when it is moved down and up. Null where there is only one way. */
  down: number | null;
  up: number | null;
}

/**
 * What moves the total? Each input is moved on its own by a plain step, everything else stays, and
 * the payment is worked out anew. The result is the change of interest and fees over the whole loan,
 * sorted by the size of the effect.
 */
export function sensitivity(spec: LoanSpec, base: Schedule, loan: { amount: number; upfrontFee: number }, longestYears: number): Effect[] {
  const cost = (schedule: Schedule) => schedule.totals.interest + schedule.totals.fee;
  const from = cost(base);
  const changed = (change: Partial<LoanSpec>) => {
    const schedule = buildSchedule({ ...spec, fixedPayment: undefined, ...change });
    return schedule.neverEnds ? null : cost(schedule) - from;
  };
  const perYear = PERIODS_PER_YEAR[spec.frequency];
  const effects: Effect[] = [];

  const move = (rate: number, points: number) => Math.max(0, Math.round((rate + points) * 1e6) / 1e6);
  const rate = (points: number) => changed({ annualRate: move(spec.annualRate, points), rateChanges: spec.rateChanges.map((change) => ({ ...change, rate: move(change.rate, points) })) });
  // Below one point there is less to take away than to add.
  const lowest = Math.min(1, spec.annualRate);
  effects.push({ lever: "rate", step: 1, down: lowest === 1 ? rate(-1) : null, up: rate(1) });

  const years = spec.periods / perYear;
  const step = years > 8 ? 5 : 1;
  const shorter = spec.periods - step * perYear;
  const longer = spec.periods + step * perYear;
  effects.push({
    lever: "term",
    step,
    down: shorter > spec.interestOnlyPeriods && shorter >= 1 ? changed({ periods: shorter }) : null,
    up: longer <= longestYears * perYear ? changed({ periods: longer }) : null,
  });

  effects.push({ lever: "amount", step: 10, down: changed({ principal: roundHalfUp(spec.principal * 0.9) }), up: changed({ principal: roundHalfUp(spec.principal * 1.1) }) });

  // A tenth of the payment, as a round number.
  const tenth = base.rows[0].payment / 10;
  const round = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, tenth))));
  const extra = Math.max(1, Math.round(tenth / round) * round);
  effects.push({ lever: "extra", step: extra, down: spec.extraPerPeriod >= extra ? changed({ extraPerPeriod: spec.extraPerPeriod - extra }) : null, up: changed({ extraPerPeriod: spec.extraPerPeriod + extra }) });

  const other: Frequency = spec.frequency === "biweekly" ? "monthly" : "biweekly";
  const scale = PERIODS_PER_YEAR[other] / perYear;
  const often = changed({
    frequency: other,
    periods: Math.max(1, Math.round(spec.periods * scale)),
    interestOnlyPeriods: Math.round(spec.interestOnlyPeriods * scale),
    extraPerPeriod: roundHalfUp(spec.extraPerPeriod / scale),
    extraBefore: spec.extraBefore?.map((one) => ({ ...one, amount: roundHalfUp(one.amount / scale) })),
    feePerPeriod: roundHalfUp(spec.feePerPeriod / scale),
  });
  effects.push({ lever: "frequency", step: 0, frequency: other, down: null, up: often });

  // Fees that were added to the loan cost interest as well.
  if (loan.upfrontFee + base.totals.fee > 0) {
    const free = changed({ principal: loan.amount, feePerPeriod: 0 });
    effects.push({ lever: "fees", step: 0, down: free === null ? null : free - loan.upfrontFee, up: null });
  }

  if (spec.type === "interestOnly" && spec.interestOnlyPeriods > 0) effects.push({ lever: "interestOnly", step: 0, down: changed({ type: "standard", interestOnlyPeriods: 0 }), up: null });

  const size = (effect: Effect) => Math.max(Math.abs(effect.down ?? 0), Math.abs(effect.up ?? 0));
  return effects.filter((effect) => effect.down !== null || effect.up !== null).sort((a, b) => size(b) - size(a));
}
