import { parts } from "./loan/dates";
import type { ScheduleRow } from "./loan/engine";

/** What goes into the loan and what is interest, for one payment or for all payments of a year. */
export interface Split {
  label: string;
  /** The first payment in it. */
  index: number;
  interest: number;
  repaid: number;
  extra: number;
}

export const splitOf = (row: ScheduleRow, index: number): Split => ({ label: row.date, index, interest: row.interest, repaid: row.principal, extra: row.extra });

export function splitYears(rows: readonly ScheduleRow[]): Split[] {
  const years: Split[] = [];
  rows.forEach((row, index) => {
    const label = String(parts(row.date).year);
    let year = years.at(-1);
    if (year?.label !== label) {
      year = { label, index, interest: 0, repaid: 0, extra: 0 };
      years.push(year);
    }
    year.interest += row.interest;
    year.repaid += row.principal;
    year.extra += row.extra;
  });
  return years;
}

export const paidIn = (one: Split): number => one.interest + one.repaid + one.extra;

/**
 * Columns side by side in a box 1000 wide and 100 high: extra payments at the bottom, what is
 * repaid above them, interest on top. `gap` is the free part of each column.
 */
export function layers(columns: readonly Split[], most: number, gap = 0): { extra: string; repaid: string; interest: string } {
  const width = 1000 / columns.length;
  const x = (at: number) => Math.round(at * width * 10) / 10;
  const y = (amount: number) => (most > 0 ? Math.round((1 - amount / most) * 10000) / 100 : 100);
  const between = (low: (one: Split) => number, high: (one: Split) => number) => {
    if (gap > 0) return columns.map((one, index) => (high(one) > low(one) ? `M${x(index + gap / 2)} ${y(low(one))}V${y(high(one))}H${x(index + 1 - gap / 2)}V${y(low(one))}Z` : "")).join("");
    const upper = columns.map((one, index) => `${index ? "V" : "M0 "}${y(high(one))}H${x(index + 1)}`).join("");
    const lower = [...columns].reverse().map((one, index) => `V${y(low(one))}H${x(columns.length - 1 - index)}`);
    return `${upper}${lower.join("")}Z`;
  };
  return {
    extra: between(() => 0, (one) => one.extra),
    repaid: between((one) => one.extra, (one) => one.extra + one.repaid),
    interest: between((one) => one.extra + one.repaid, paidIn),
  };
}

/** Interest paid by the end of each column, as an area in the same box. */
export function pathSoFar(columns: readonly Split[]): string {
  const all = columns.reduce((sum, one) => sum + one.interest, 0);
  if (all <= 0) return "";
  let sum = 0;
  const points = columns.map((one, index) => {
    sum += one.interest;
    return `L${Math.round(((index + 1) / columns.length) * 10000) / 10} ${Math.round((1 - sum / all) * 10000) / 100}`;
  });
  return `M0 100${points.join("")}V100Z`;
}
