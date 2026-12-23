import { paymentDate } from "./dates";
import { buildSchedule, type LoanSpec, type RateChange, type Schedule } from "./engine";

/** The annual rate that applies on a day, with the changes entered so far. */
export function rateOn(spec: LoanSpec, date: string): number {
  let rate = spec.annualRate;
  for (const change of [...spec.rateChanges].sort((a, b) => a.date.localeCompare(b.date))) if (change.date <= date) rate = change.rate;
  return rate;
}

/**
 * The changes with every rate from `from` on moved by `points`. Rates that were going to change then
 * change on top of it. What came before stays as it was, also in what it did to the payment.
 */
export function shifted(spec: LoanSpec, from: string, points: number, keepPayment: boolean): RateChange[] {
  const move = (date: string, rate: number): RateChange => ({ date, rate: Math.max(0, Math.round((rate + points) * 1e6) / 1e6), keepPayment });
  const before = spec.rateChanges.filter((change) => change.date <= from);
  const after = spec.rateChanges.filter((change) => change.date > from).map((change) => move(change.date, change.rate));
  return [...before, move(from, rateOn(spec, from)), ...after];
}

export interface Rise {
  points: number;
  /** The start of the first period at the new rate. */
  date: string;
  /** The new rate on the day of the rise. */
  rate: number;
  schedule: Schedule;
  /** The first payment at the new rate, and how much more that is than the same payment without the rise. */
  payment: number;
  more: number;
  /** More interest over the whole loan. */
  moreInterest: number;
}

/**
 * What if the rate rises by some points from a day on? Either the payment goes up and the end stays,
 * or (`keepPayment`) the payment stays and the end moves. Returns null when the loan is over by then.
 */
export function rise(spec: LoanSpec, base: Schedule, from: string, points: number, keepPayment: boolean): Rise | null {
  // The first payment whose period starts on or after the day: the same rule the schedule follows.
  const at = base.rows.findIndex((_, index) => paymentDate(spec.startDate, spec.frequency, index) >= from);
  if (at < 0) return null;
  const rateChanges = shifted(spec, from, points, keepPayment);
  const schedule = buildSchedule({ ...spec, rateChanges });
  const payment = schedule.rows[at]?.payment ?? 0;
  return {
    points,
    date: paymentDate(spec.startDate, spec.frequency, at),
    rate: rateOn({ ...spec, rateChanges }, from),
    schedule,
    payment,
    more: payment - base.rows[at].payment,
    moreInterest: schedule.totals.interest - base.totals.interest,
  };
}
