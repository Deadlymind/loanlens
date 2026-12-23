import { describe, expect, it } from "vitest";
import { extraToFinishBy } from "./aim";
import { buildSchedule, type LoanSpec } from "./engine";
import { refinance } from "./refinance";
import { rise } from "./rise";

/*
 * Loans of every kind, drawn by lot and worked out a second time without a line of the engine:
 * cents as whole numbers of any length, rates with sixty digits, the calendar by hand. The lot
 * falls the same way every time, so what fails once can be looked into.
 */

const ONE = 10n ** 60n;
const times = (a: bigint, b: bigint) => (a * b) / ONE;
const over = (a: bigint, b: bigint) => (a * ONE) / b;
/** Half a cent becomes a cent, also where a third was cut off after sixty digits. */
const cents = (a: bigint) => (2n * a + ONE + 10n ** 20n) / (2n * ONE);

function power(base: bigint, exponent: number): bigint {
  let result = ONE;
  for (let bits = exponent, square = base; bits > 0; bits >>= 1, square = times(square, square)) if (bits & 1) result = times(result, square);
  return result;
}

/** By Newton's method, for values a little above 1. */
function root(value: bigint, degree: number): bigint {
  let guess = value;
  for (let round = 0; round < 200; round++) {
    const next = (BigInt(degree - 1) * guess + over(value, power(guess, degree - 1))) / BigInt(degree);
    if (next >= guess) break;
    guess = next;
  }
  return guess;
}

const paid = { monthly: 12, semimonthly: 24, biweekly: 26, weekly: 52, quarterly: 4 };
const compounded = { monthly: 12, quarterly: 4, semiannual: 2, annual: 1, daily: 365 };
const shared = (a: number, b: number): number => (b === 0 ? a : shared(b, a % b));

/** The interest for one payment, as a part of what is owed. */
function part(percent: number, { frequency, compounding }: LoanSpec): bigint {
  const year = (BigInt(Math.round(percent * 1e6)) * ONE) / 100_000_000n;
  const payments = paid[frequency];
  if (compounding === "same") return year / BigInt(payments);
  const often = compounded[compounding];
  const both = shared(often, payments);
  return root(power(ONE + year / BigInt(often), often / both), payments / both) - ONE;
}

/** The equal payment that repays an amount, in whole cents. */
function equal(amount: bigint, rate: bigint, count: number): bigint {
  if (rate === 0n) return cents((amount * ONE) / BigInt(count));
  const grown = power(ONE + rate, count);
  return cents(over(amount * times(rate, grown), grown - ONE));
}

const lengthOf = (year: number, month: number) => (month === 2 ? (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31);
const write = (year: number, month: number, day: number) => `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
function months(from: string, count: number): string {
  const [year, month, day] = from.split("-").map(Number);
  const all = year * 12 + month - 1 + count;
  const [y, m] = [Math.floor(all / 12), (all % 12) + 1];
  return write(y, m, Math.min(day, lengthOf(y, m)));
}
function days(from: string, count: number): string {
  let [year, month, day] = from.split("-").map(Number);
  day += count;
  while (day > lengthOf(year, month)) {
    day -= lengthOf(year, month);
    month = (month % 12) + 1;
    if (month === 1) year++;
  }
  return write(year, month, day);
}
function due({ frequency, startDate }: LoanSpec, count: number): string {
  if (frequency === "weekly") return days(startDate, 7 * count);
  if (frequency === "biweekly") return days(startDate, 14 * count);
  if (frequency === "semimonthly") return days(months(startDate, Math.floor(count / 2)), count % 2 ? 15 : 0);
  return months(startDate, frequency === "quarterly" ? 3 * count : count);
}

const byDay = <T extends { date: string }>(list: readonly T[]) => list.map((one, at) => ({ ...one, at })).sort((a, b) => (a.date === b.date ? a.at - b.at : a.date < b.date ? -1 : 1));

type Line = { date: string; interest: number; principal: number; extra: number; balance: number };

function again(spec: LoanSpec): Line[] {
  const lines: Line[] = [];
  const quiet = spec.type === "interestOnly" ? Math.min(spec.interestOnlyPeriods, spec.periods - 1) : 0;
  const forever = 100 * paid[spec.frequency];
  // A change up to the first day only says which rate the loan begins with.
  const turns = byDay(spec.rateChanges).map((turn) => ({ ...turn, keep: turn.keepPayment ?? (spec.keepPayment === true && turn.date > spec.startDate) }));
  const lumps = byDay(spec.lumpSums);
  const earlier = byDay(spec.extraBefore ?? []).filter(({ date }) => date < (spec.extraFrom ?? ""));
  const yearly = earlier[0]?.date ?? spec.extraFrom ?? "";
  const years = new Set<number>();
  let owed = BigInt(spec.principal);
  // What would be owed without any extra. A new payment is worked out from that.
  let planned = owed;
  let rate = spec.annualRate;
  let payment = equal(planned, part(rate, spec), spec.periods);
  let last: number | null = spec.periods;

  for (let count = 1; count <= (last ?? forever) && owed > 0n; count++) {
    const [before, date] = [due(spec, count - 1), due(spec, count)];
    const repays = spec.type === "standard" || (spec.type === "interestOnly" && count > quiet);
    while (turns.length && turns[0].date <= before) {
      const [turn] = turns.splice(0, 1);
      if (turn.rate === rate) continue;
      if (repays && turn.keep) last = null;
      else if (repays) {
        if (last === null) {
          // The end this loan would have had if nothing else had changed.
          last = count - 1;
          for (let rest = planned; rest > 0n && last < forever; last++) {
            const less = payment - cents(rest * part(rate, spec));
            rest = less > 0n && 20n * (rest - less) <= payment ? 0n : rest - less;
          }
        }
        payment = equal(planned, part(turn.rate, spec), last - count + 1);
      }
      rate = turn.rate;
    }
    const now = part(rate, spec);
    if (spec.type === "interestOnly" && count === quiet + 1) {
      payment = equal(planned, now, spec.periods - quiet);
      last = spec.periods;
    }

    const interest = cents(owed * now);
    let principal = spec.type === "fixedPrincipal" ? cents((BigInt(spec.principal) * ONE) / BigInt(spec.periods)) : repays && payment > interest ? payment - interest : 0n;
    // The last payment takes what is left, and so does a kept one when less than a twentieth of it would remain.
    if (principal > owed || count === last || (last === null && principal > 0n && 20n * (owed - principal) <= payment)) principal = owed;

    let more = date >= (spec.extraFrom ?? "") ? spec.extraPerPeriod : (earlier.filter((one) => one.date <= date).at(-1)?.amount ?? 0);
    const [year, month] = date.split("-").map(Number);
    const season = month >= spec.extraAnnualMonth ? year : year - 1;
    const since = write(season, spec.extraAnnualMonth, 1).slice(0, 7);
    // Once a year: in its month, or with the next payment where a quarterly loan has none in that month.
    const itsTurn = month === spec.extraAnnualMonth || (since > spec.startDate.slice(0, 7) && (yearly <= spec.startDate || since >= yearly.slice(0, 7)));
    if (spec.extraAnnual > 0 && date >= yearly && itsTurn && !years.has(season)) {
      more += spec.extraAnnual;
      years.add(season);
    }
    while (lumps.length && lumps[0].date <= date) more += lumps.splice(0, 1)[0].amount;

    const extra = BigInt(more) > owed - principal ? owed - principal : BigInt(more);
    owed -= principal + extra;
    if (repays) {
      const less = payment - cents(planned * now);
      planned = less <= 0n ? planned : less > planned ? 0n : planned - less;
    }
    lines.push({ date, interest: Number(interest), principal: Number(principal), extra: Number(extra), balance: Number(owed) });
  }
  return lines;
}

/* The lot. */
let state = 20261223;
const lot = () => (state = (state * 1103515245 + 12345) % 2147483648) / 2147483648;
const one = <T>(list: readonly T[]): T => list[Math.floor(lot() * list.length)];
const from = (least: number, most: number) => least + Math.floor(lot() * (most - least + 1));
const now = (odds: number) => lot() < odds;

function loan(): LoanSpec {
  const frequency = one(["monthly", "monthly", "monthly", "semimonthly", "biweekly", "weekly", "quarterly"] as const);
  const years = one([1, 2, 3, 5, 7, 10, 15, 20, 25, 30]);
  const periods = Math.max(2, years * paid[frequency] + from(-3, 3));
  const type = one(["standard", "standard", "standard", "interestOnly", "fixedPrincipal"] as const);
  const startDate = one([write(from(2020, 2028), from(1, 12), one([1, 15, 28])), "2024-01-31", "2024-02-29", "2025-08-30"]);
  const principal = one([from(1_000_00, 900_000_00), from(5_000_00, 60_000_00), 200_000_00]);
  const usual = Math.round(principal / periods);
  const rate = () => one([0, 3, 4.5, 6, 7.5, 8, from(1, 1500) / 100, from(100, 12000) / 1000]);
  const day = () => `${months(startDate, from(-2, years * 12)).slice(0, 8)}${String(from(1, 28)).padStart(2, "0")}`;
  const extraFrom = now(0.25) ? day() : undefined;
  return {
    principal,
    annualRate: rate(),
    periods,
    frequency,
    compounding: one(["same", "same", "same", "monthly", "quarterly", "semiannual", "annual", "daily"] as const),
    type,
    interestOnlyPeriods: type === "interestOnly" ? from(0, Math.floor(periods / 2)) : 0,
    startDate,
    extraPerPeriod: now(0.5) ? from(1, usual) : 0,
    extraAnnual: now(0.2) ? from(1, 6 * usual) : 0,
    extraAnnualMonth: from(1, 12),
    extraFrom,
    extraBefore: extraFrom && now(0.5) ? [day(), day()].map((date) => ({ date, amount: from(0, usual) })) : undefined,
    lumpSums: now(0.25) ? [day(), day()].map((date) => ({ date, amount: from(0, 12 * usual) })) : [],
    rateChanges: now(0.4) ? [day(), day()].map((date) => ({ date, rate: rate() })) : [],
    keepPayment: now(0.3),
    feePerPeriod: now(0.2) ? from(1, 10_00) : 0,
    taxPerPeriod: 0,
    insurancePerPeriod: 0,
    otherPerPeriod: 0,
  };
}

const linesOf = (spec: LoanSpec): Line[] => buildSchedule(spec).rows.map(({ date, interest, principal, extra, balance }) => ({ date, interest, principal, extra, balance }));
const interestOf = (lines: readonly Line[]) => lines.reduce((sum, line) => sum + line.interest, 0);
const endOf = (lines: readonly Line[]) => (lines[lines.length - 1].balance > 0 ? "never" : lines[lines.length - 1].date);
/** Loans that come to an end, each with a day on which one of its payments falls. */
function* lots(count: number): Generator<{ spec: LoanSpec; lines: Line[]; at: number; name: string }> {
  for (let drawn = 0; drawn < count; ) {
    const spec = loan();
    const lines = again(spec);
    if (endOf(lines) === "never" || lines.length < 4) continue;
    drawn++;
    yield { spec, lines, at: from(0, lines.length - 3), name: JSON.stringify(spec) };
  }
}

describe("loans drawn by lot, against a second calculation", () => {
  it("agrees on the day, the interest and the rest of every payment", () => {
    for (let count = 0; count < 120; count++) {
      const spec = loan();
      expect(linesOf(spec), JSON.stringify(spec)).toEqual(again(spec));
    }
  }, 60_000);

  it("finds the smallest extra that ends a loan by a day", () => {
    for (const { spec, lines, at, name } of lots(40)) {
      const by = lines[at].date;
      const aim = extraToFinishBy(spec, by);
      const ends = (extraPerPeriod: number) => endOf(again({ ...spec, extraPerPeriod }));
      if (aim.ok) {
        expect(ends(aim.extra) <= by, name).toBe(true);
        if (aim.extra > 0) expect(ends(aim.extra - 1) > by, name).toBe(true);
      } else {
        expect(ends(spec.principal), name).toBe(aim.earliest);
        expect(aim.earliest > by, name).toBe(true);
      }
    }
  }, 60_000);

  it("works out higher rates and leaves everything before them as it was", () => {
    for (const { spec, lines, at, name } of lots(60)) {
      const [day, points, keepPayment] = [lines[at].date, from(1, 3), now(0.5)];
      const raised = (rate: number) => Math.round((rate + points) * 1e6) / 1e6;
      const until = byDay(spec.rateChanges).filter(({ date }) => date <= day);
      const after = byDay(spec.rateChanges).filter(({ date }) => date > day);
      const higher = again({ ...spec, rateChanges: [...until, { date: day, rate: raised(until.at(-1)?.rate ?? spec.annualRate), keepPayment }, ...after.map(({ date, rate }) => ({ date, rate: raised(rate), keepPayment }))] });
      const result = rise(spec, buildSchedule(spec), day, points, keepPayment);
      if (!result) throw new Error(name);
      expect(result.moreInterest, name).toBe(interestOf(higher) - interestOf(lines));
      expect(result.schedule.rows.slice(0, at + 1).map((row) => row.balance), name).toEqual(lines.slice(0, at + 1).map((line) => line.balance));
      expect(result.payment, name).toBe(higher[at + 1].interest + higher[at + 1].principal);
      expect(result.more, name).toBe(result.payment - lines[at + 1].interest - lines[at + 1].principal);
    }
  }, 60_000);

  it("works out what a new loan for the rest saves, and from when", () => {
    for (const { spec, lines, at, name } of lots(60)) {
      if (lines[at].balance === 0) continue;
      const plan = { from: lines[at].date, rate: from(0, 900) / 100, periods: now(0.5) ? null : from(6, 200), costs: now(0.5) ? 0 : from(1, 5_000_00), addCosts: now(0.5) };
      const result = refinance(spec, buildSchedule(spec), plan);
      if (!result) throw new Error(name);
      const rest = lines.slice(at + 1);
      const fresh = again({
        ...spec,
        principal: lines[at].balance + (plan.addCosts ? plan.costs : 0),
        annualRate: plan.rate,
        periods: plan.periods ?? Math.max(1, spec.periods - at - 1),
        type: "standard",
        interestOnlyPeriods: 0,
        startDate: plan.from,
        lumpSums: spec.lumpSums.filter(({ date }) => date > plan.from),
        rateChanges: [],
      });
      // How far ahead the new loan is after so many payments.
      const ahead = (count: number) => interestOf(rest.slice(0, count)) - interestOf(fresh.slice(0, count)) + spec.feePerPeriod * (Math.min(count, rest.length) - Math.min(count, fresh.length)) - plan.costs;
      const all = Math.max(rest.length, fresh.length);
      expect(result.saves, name).toBe(ahead(all));
      expect(result.pays !== null && result.until === null, name).toBe(ahead(all) >= 0);
      if (result.pays?.count) expect(ahead(result.pays.count) >= 0 && ahead(result.pays.count - 1) < 0, name).toBe(true);
    }
  }, 60_000);
});
