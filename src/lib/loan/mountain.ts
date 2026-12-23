import { PERIODS_PER_YEAR, addMonths, parts, type Frequency } from "./dates";
import type { Schedule } from "./engine";

/**
 * The loan as a mountain. Along the ground runs time, the height is everything still to be paid:
 * the loan itself in blue and, on top of it, the interest still to come. Nothing here is drawn by
 * hand: every edge comes from the schedule.
 */
export interface Profile {
  start: string;
  end: string;
  /** Days since 1970 for the start and every payment after it. */
  days: number[];
  dates: string[];
  balance: number[];
  /** Interest still to come after each payment. */
  interest: number[];
  /** Everything still to be paid on the first day. */
  top: number;
}

export const dayOf = (iso: string): number => {
  const { year, month, day } = parts(iso);
  return Math.round(Date.UTC(year, month - 1, day) / 86_400_000);
};

export const isoOf = (day: number): string => new Date(day * 86_400_000).toISOString().slice(0, 10);

export function profileOf(schedule: Schedule, principal: number, start: string): Profile {
  let left = schedule.totals.interest;
  const days = [dayOf(start)];
  const dates = [start];
  const balance = [principal];
  const interest = [left];
  for (const row of schedule.rows) {
    left -= row.interest;
    days.push(dayOf(row.date));
    dates.push(row.date);
    balance.push(row.balance);
    interest.push(left);
  }
  return { start, end: dates[dates.length - 1], days, dates, balance, interest, top: principal + schedule.totals.interest };
}

/** Where a day stands between two others, 0 to 1. */
export interface Frame {
  from: number;
  to: number;
  top: number;
}

/** The drawing is 1000 units wide and 1000 high, and is stretched to the size it gets. */
export const UNITS = 1000;
const round = (value: number) => Math.round(value * 10) / 10;
export const acrossOf = (day: number, frame: Frame): number => (frame.to > frame.from ? ((day - frame.from) / (frame.to - frame.from)) * UNITS : 0);
export const heightOf = (amount: number, frame: Frame): number => (frame.top > 0 ? (1 - amount / frame.top) * UNITS : UNITS);

/** The last payment on or before a day. */
export function indexOn(profile: Profile, day: number): number {
  let low = 0;
  let high = profile.days.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (profile.days[middle] <= day) low = middle;
    else high = middle - 1;
  }
  return low;
}

/** The payment closest to a day: what a pointer on the mountain means. */
export function nearest(profile: Profile, day: number): number {
  const before = indexOn(profile, day);
  const after = Math.min(profile.days.length - 1, before + 1);
  return day - profile.days[before] <= profile.days[after] - day ? before : after;
}

/**
 * How far down the summit has to come, so that nobody on the way walks behind words that stand in the sky on the right.
 * Going left to right the way only goes down, so the place to look at is where the words begin: `share` of the way along
 * the ground. The rest is in pixels from the top: where the words end, how tall somebody is, and where the ground is.
 */
export function skyFor(profile: Profile, frame: Frame, { share, words, tall, ground }: { share: number; words: number; tall: number; ground: number }): number {
  const height = wholeOf(profile, indexOn(profile, frame.from + share * (frame.to - frame.from))) / frame.top;
  if (!(height > 0)) return 0;
  const summit = (words + tall - (1 - height) * ground) / height;
  // A mountain it remains, whatever is said above it.
  return Math.round(Math.min(Math.max(0, summit), ground * 0.55));
}

type Amounts = (profile: Profile, index: number) => number;
export const wholeOf: Amounts = (profile, index) => profile.balance[index] + profile.interest[index];
export const loanOf: Amounts = (profile, index) => profile.balance[index];

/** Which payments the outline needs: all of a short loan; of a long one enough for a smooth line, and every step down. */
export function outline(profile: Profile, most = 180): number[] {
  const last = profile.days.length - 1;
  if (last <= most) return profile.days.map((_, index) => index);
  const stride = Math.ceil(last / most);
  const usual = profile.top / last;
  const chosen = new Set<number>([0, last]);
  for (let index = 0; index <= last; index += stride) chosen.add(index);
  // A lump sum is a cliff: both of its edges have to stay sharp.
  for (let index = 1; index <= last; index++) {
    if (wholeOf(profile, index - 1) - wholeOf(profile, index) > usual * 3) {
      chosen.add(index - 1);
      chosen.add(index);
    }
  }
  return [...chosen].sort((a, b) => a - b);
}

/** Between two payments the debt stands still in truth. The line runs straight from one to the next, as a slope does. */
function amountOn(profile: Profile, day: number, amounts: Amounts): number {
  const index = indexOn(profile, day);
  const next = Math.min(profile.days.length - 1, index + 1);
  if (next === index) return amounts(profile, index);
  const share = Math.max(0, day - profile.days[index]) / (profile.days[next] - profile.days[index]);
  return amounts(profile, index) + (amounts(profile, next) - amounts(profile, index)) * share;
}

const point = (day: number, amount: number, frame: Frame) => `${round(acrossOf(day, frame))} ${round(heightOf(amount, frame))}`;

/** The line along the top of a layer, for a stroke. */
export function edgePath(profile: Profile, frame: Frame, amounts: Amounts): string {
  return `M${outline(profile)
    .map((index) => point(profile.days[index], amounts(profile, index), frame))
    .join("L")}`;
}

/** The whole mountain down to the ground. */
export function bodyPath(profile: Profile, frame: Frame, amounts: Amounts): string {
  return `${edgePath(profile, frame, amounts)}L${point(profile.days[profile.days.length - 1], 0, frame)}L${point(profile.days[0], 0, frame)}Z`;
}

/** The interest: from the top of the mountain down to the balance. */
export function capPath(profile: Profile, frame: Frame): string {
  const chosen = outline(profile);
  const under = [...chosen].reverse().map((index) => point(profile.days[index], profile.balance[index], frame));
  return `${edgePath(profile, frame, wholeOf)}L${under.join("L")}Z`;
}

export interface Folds {
  /** How many months lie between two folds. 0: one fold for each payment. */
  months: number;
  /** The dates of the folds, first and last day included. */
  dates: string[];
}

/** Folds in the rock stand for years, or for shorter steps where a loan is short: as many as one can still see. */
export function foldsOf(profile: Profile, frequency: Frequency, most = 40): Folds {
  const steps = [1, 3, 6, 12, 24];
  const last = profile.days.length - 1;
  const months = (last * 12) / PERIODS_PER_YEAR[frequency];
  if (months < 4) return { months: 0, dates: profile.dates };
  const step = steps.find((one) => months / one <= most) ?? 24;
  const dates: string[] = [];
  for (let k = 0; ; k++) {
    const date = addMonths(profile.start, k * step);
    if (date >= profile.end || k > 200) break;
    dates.push(date);
  }
  dates.push(profile.end);
  return { months: step, dates };
}

export interface Facets {
  /** Sides that face the light. */
  lit: string;
  /** Sides in the shade. */
  shade: string;
}

/**
 * The rock of one layer between two lines. From each fold on the upper line a spur runs down and
 * forward to the lower one: its front lies in the light, its back in the shade.
 */
export function facetsOf(profile: Profile, folds: Folds, frame: Frame, upper: Amounts, lower: Amounts | null): Facets {
  const days = folds.dates.map(dayOf);
  const top = days.map((day) => amountOn(profile, day, upper));
  const low = (day: number) => (lower ? amountOn(profile, day, lower) : 0);
  let lit = "";
  let shade = "";
  for (let k = 0; k < days.length - 1; k++) {
    const [a, b] = [days[k], days[k + 1]];
    const width = b - a;
    // The higher the rock, the further its spurs reach.
    const lean = lower ? 0.35 : 0.55 + 0.9 * (top[k] / frame.top);
    const foot = Math.min(days[days.length - 1], a + width * lean);
    const next = Math.min(days[days.length - 1], b + width * (lower ? 0.35 : 0.55 + 0.9 * (top[k + 1] / frame.top)));
    const middle = foot + (next - foot) * 0.46;
    const crest = point(a, top[k], frame);
    const following = point(b, top[k + 1], frame);
    shade += `M${crest}L${point(foot, low(foot), frame)}L${point(middle, low(middle), frame)}Z`;
    lit += `M${crest}L${point(middle, low(middle), frame)}L${point(next, low(next), frame)}L${following}Z`;
  }
  return { lit, shade };
}

/** Round amounts for the lines of equal height, at most `most` of them, from the bottom up. */
export function levelsOf(top: number, digits: number, most = 4): number[] {
  if (top <= 0) return [];
  const unit = 10 ** digits;
  const raw = top / unit / most;
  const size = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * size).find((one) => one >= raw) ?? raw;
  const levels: number[] = [];
  for (let level = step; level * unit < top * 0.985; level += step) levels.push(Math.round(level * unit));
  return levels;
}

/** Years to print under the ground, evenly spaced and at most `most`. Loans under three years get months. */
export function marksOf(from: string, to: string, most: number): { date: string; month: boolean }[] {
  const first = parts(from);
  const days = dayOf(to) - dayOf(from);
  if (days <= 0) return [];
  if (days < 3 * 366) {
    const months = Math.max(1, Math.round(days / 30.44));
    const step = [1, 2, 3, 6, 12].find((one) => months / one <= most) ?? 12;
    const marks: { date: string; month: boolean }[] = [];
    let date = addMonths(`${from.slice(0, 7)}-01`, 1);
    while (date <= to) {
      marks.push({ date, month: true });
      date = addMonths(date, step);
    }
    return marks;
  }
  const years = days / 365.25;
  const step = [1, 2, 5, 10, 20].find((one) => years / one <= most) ?? 20;
  const marks: { date: string; month: boolean }[] = [];
  for (let year = Math.ceil((from === `${first.year}-01-01` ? first.year : first.year + 1) / step) * step; `${year}-01-01` <= to; year += step) marks.push({ date: `${year}-01-01`, month: false });
  return marks;
}

/** The part of a mountain that still lies ahead from one payment on. It begins with a cliff. */
export function ahead(profile: Profile, index: number): Profile {
  const from = Math.min(Math.max(0, index), profile.days.length - 1);
  return {
    start: profile.dates[from],
    end: profile.end,
    days: profile.days.slice(from),
    dates: profile.dates.slice(from),
    balance: profile.balance.slice(from),
    interest: profile.interest.slice(from),
    top: wholeOf(profile, from),
  };
}
