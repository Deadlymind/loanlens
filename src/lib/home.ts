import { SAMPLE_NAME, sampleLoan } from "./desk";
import type { ScheduleRow } from "./loan/engine";
import { resolve, type Resolved, type Scenario } from "./loan/scenario";

/** The four numbers on the home page. */
export interface Basics {
  amount: number;
  rate: number;
  years: number;
  extra: number;
}

const sample = sampleLoan();
export const sampleBasics: Basics = { amount: sample.amount, rate: sample.rate, years: sample.termYears, extra: sample.extraPeriod };

/** The loan these numbers stand for, ready for the calculator. */
export function loanFrom(basics: Basics, change: Partial<Scenario> = {}): Scenario {
  const months = Math.max(1, Math.round(basics.years * 12));
  const untouched = Object.is(basics.amount, sampleBasics.amount) && basics.rate === sampleBasics.rate && basics.years === sampleBasics.years;
  return {
    ...sampleLoan(),
    name: untouched ? SAMPLE_NAME : "",
    amount: basics.amount,
    rate: basics.rate,
    termYears: Math.floor(months / 12),
    termMonths: months % 12,
    extraPeriod: basics.extra,
    ...change,
  };
}

/** The home page only takes numbers a loan can be made of, so there is always a result. */
export function work(scenario: Scenario, digits: number): Resolved {
  const result = resolve(scenario, digits);
  if (!result.ok) throw new Error(result.error);
  return result;
}

/** The end of a slider for an amount: a little more than `value`, as a round number, and a step to match. */
export function reach(value: number): { max: number; step: number } {
  const size = 10 ** Math.floor(Math.log10(Math.max(0.01, value)));
  const max = Math.round(Math.ceil((value / size) * 10 - 1e-9) * size * 1000) / 10_000;
  const fine = max / 200;
  const unit = 10 ** Math.floor(Math.log10(fine));
  const step = ([1, 2, 5, 10].find((factor) => factor * unit >= fine) ?? 10) * unit;
  return { max, step: Math.round(step * 1e6) / 1e6 };
}

/** Long figures need another arrangement where there is little room: an ordinary house costs two billion rupiah. */
export const longerThan = (most: number, ...figures: string[]): boolean => figures.some((figure) => figure.length > most);

/** The first payment of which more goes into the loan than into interest, or -1. */
export const turning = (rows: readonly ScheduleRow[]): number => rows.findIndex((row) => row.principal + row.extra > row.interest);
