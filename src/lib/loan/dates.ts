/** Calendar dates are handled as ISO strings (YYYY-MM-DD) so time zones never shift a day. */

export type Frequency = "monthly" | "semimonthly" | "biweekly" | "weekly" | "quarterly";

export const PERIODS_PER_YEAR: Record<Frequency, number> = {
  monthly: 12,
  semimonthly: 24,
  biweekly: 26,
  weekly: 52,
  quarterly: 4,
};

const pad = (n: number) => String(n).padStart(2, "0");

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export function parts(iso: string): { year: number; month: number; day: number } {
  const [year, month, day] = iso.split("-").map(Number);
  return { year, month, day };
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Add whole months, keeping the day of the month where it exists (31 Jan + 1 month = 28 or 29 Feb). */
export function addMonths(iso: string, months: number): string {
  const { year, month, day } = parts(iso);
  const index = year * 12 + (month - 1) + months;
  const y = Math.floor(index / 12);
  const m = (index % 12) + 1;
  return `${y}-${pad(m)}-${pad(Math.min(day, daysInMonth(y, m)))}`;
}

export function addDays(iso: string, days: number): string {
  const { year, month, day } = parts(iso);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/**
 * The date payment number `k` falls due, counting from the loan's start date (k = 0 is the start
 * date itself). Every date is worked out from the start date, not from the previous payment, so
 * a loan that starts on the 31st returns to the 31st after a short month.
 */
export function paymentDate(start: string, frequency: Frequency, k: number): string {
  switch (frequency) {
    case "monthly":
      return addMonths(start, k);
    case "quarterly":
      return addMonths(start, k * 3);
    case "semimonthly": {
      const base = addMonths(start, Math.floor(k / 2));
      return k % 2 === 1 ? addDays(base, 15) : base;
    }
    case "biweekly":
      return addDays(start, k * 14);
    case "weekly":
      return addDays(start, k * 7);
  }
}

export function todayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Whole months between two ISO dates, ignoring the day of the month. */
export function monthsBetween(from: string, to: string): number {
  const a = parts(from);
  const b = parts(to);
  return (b.year - a.year) * 12 + (b.month - a.month);
}
