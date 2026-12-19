import { PERIODS_PER_YEAR, isIsoDate, monthsBetween, todayIso, type Frequency } from "./dates";
import {
  buildSchedule,
  effectiveCost,
  periodicRate,
  type Compounding,
  type EffectiveCost,
  type LoanSpec,
  type RepaymentType,
  type Schedule,
} from "./engine";
import { roundHalfUp, toMinor } from "./money";
import { solveAmount, solveRate, solveTerm } from "./solve";

export type SolveFor = "payment" | "amount" | "term" | "rate";

export interface DatedAmount {
  id: string;
  date: string;
  amount: number;
}

export interface DatedRate {
  id: string;
  date: string;
  rate: number;
}

/** What the form edits. Money is in major units (dollars), exactly as typed. */
export interface Scenario {
  id: string;
  name: string;
  solve: SolveFor;
  amountMode: "loan" | "price";
  amount: number;
  price: number;
  downMode: "amount" | "percent";
  down: number;
  rate: number;
  termYears: number;
  termMonths: number;
  startDate: string;
  frequency: Frequency;
  compounding: Compounding;
  type: RepaymentType;
  ioYears: number;
  ioMonths: number;
  /** The payment to aim for when solving for amount, term or rate. */
  targetPayment: number;
  upfrontFee: number;
  financeFee: boolean;
  periodFee: number;
  taxYear: number;
  insuranceYear: number;
  otherMonth: number;
  extraPeriod: number;
  extraAnnual: number;
  extraAnnualMonth: number;
  lumps: DatedAmount[];
  rateChanges: DatedRate[];
}

export const MAX_SCENARIOS = 4;
export const MAX_TERM_YEARS = 60;

let counter = 0;
export function newId(): string {
  counter += 1;
  return `${Date.now().toString(36)}${counter.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

export function defaultScenario(name = "Scenario A", startDate = todayIso()): Scenario {
  return {
    id: newId(),
    name,
    solve: "payment",
    amountMode: "loan",
    amount: 200000,
    price: 250000,
    downMode: "percent",
    down: 20,
    rate: 6,
    termYears: 30,
    termMonths: 0,
    startDate,
    frequency: "monthly",
    compounding: "same",
    type: "standard",
    ioYears: 5,
    ioMonths: 0,
    targetPayment: 1200,
    upfrontFee: 0,
    financeFee: false,
    periodFee: 0,
    taxYear: 0,
    insuranceYear: 0,
    otherMonth: 0,
    extraPeriod: 0,
    extraAnnual: 0,
    extraAnnualMonth: 1,
    lumps: [],
    rateChanges: [],
  };
}

export interface Summary {
  /** Amount borrowed before any financed fee. */
  loanAmount: number;
  /** Balance the schedule starts from (loan amount plus financed fees). */
  principal: number;
  /** Starting annual rate in percent. */
  rate: number;
  /** Scheduled number of payments. */
  scheduledPeriods: number;
  /** Payments actually made (fewer than scheduled when extra payments clear the loan early). */
  periods: number;
  /** First payment of principal and interest. */
  payment: number;
  /** Interest-only loans: the payment once principal repayments start. Fixed principal: the last payment. */
  laterPayment: number | null;
  finalPayment: number;
  feePerPeriod: number;
  taxPerPeriod: number;
  insurancePerPeriod: number;
  otherPerPeriod: number;
  /** Principal and interest plus every recurring charge, for the first payment. */
  outlayPerPeriod: number;
  totalInterest: number;
  upfrontFee: number;
  /** Up-front fee plus recurring loan fees. */
  totalFees: number;
  /** Principal, interest and loan fees: everything paid because of the loan. */
  totalCost: number;
  /** Property tax, insurance and other charges over the life of the loan. */
  totalCharges: number;
  payoffDate: string;
  /** Total interest divided by the principal. */
  interestRatio: number;
  effective: EffectiveCost | null;
  /** Against the same loan with no extra payments. Null when there are none. */
  saved: { interest: number; periods: number; months: number; basePayoffDate: string; baseInterest: number } | null;
}

export interface Resolved {
  ok: true;
  scenario: Scenario;
  digits: number;
  spec: LoanSpec;
  schedule: Schedule;
  base: Schedule;
  summary: Summary;
  /** What a "solve for" mode worked out, already folded into the summary. */
  solved: { kind: SolveFor; price: number | null };
  notes: string[];
}

export interface Unresolved {
  ok: false;
  scenario: Scenario;
  error: string;
}

const num = (value: unknown, fallback = 0) => (typeof value === "number" && Number.isFinite(value) ? value : fallback);

export function termPeriods(years: number, months: number, frequency: Frequency): number {
  const totalMonths = Math.max(0, num(years)) * 12 + Math.max(0, num(months));
  return Math.round((totalMonths * PERIODS_PER_YEAR[frequency]) / 12);
}

/** Turn the form into a schedule and a summary, or explain why it cannot be worked out. */
export function resolve(scenario: Scenario, digits: number): Resolved | Unresolved {
  const s = scenario;
  const fail = (error: string): Unresolved => ({ ok: false, scenario, error });
  const n = PERIODS_PER_YEAR[s.frequency];
  const money = (value: number) => Math.max(0, toMinor(num(value), digits));
  const notes: string[] = [];

  if (!isIsoDate(s.startDate)) return fail("Enter a valid start date.");
  const startingRate = num(s.rate, -1);
  if (s.solve !== "rate" && (startingRate < 0 || startingRate > 100)) return fail("Enter an interest rate between 0% and 100%.");

  let periods = termPeriods(s.termYears, s.termMonths, s.frequency);
  const maxPeriods = MAX_TERM_YEARS * n;
  if (s.solve !== "term") {
    if (periods < 1) return fail("Enter a term of at least one payment period.");
    if (periods > maxPeriods) return fail(`Enter a term of ${MAX_TERM_YEARS} years or less.`);
  }

  const upfrontFee = money(s.upfrontFee);
  const financed = s.financeFee ? upfrontFee : 0;
  const io = s.type === "interestOnly" ? termPeriods(s.ioYears, s.ioMonths, s.frequency) : 0;
  if (s.type === "interestOnly" && s.solve !== "term" && io >= periods) {
    return fail("The interest-only period must be shorter than the term.");
  }

  let loanAmount: number;
  if (s.amountMode === "price") {
    const price = money(s.price);
    const down = s.downMode === "percent" ? roundHalfUp((price * Math.min(100, Math.max(0, num(s.down)))) / 100) : money(s.down);
    loanAmount = price - down;
    if (s.solve !== "amount" && loanAmount <= 0) return fail("The down payment covers the whole price, so there is nothing to borrow.");
  } else {
    loanAmount = money(s.amount);
    if (s.solve !== "amount" && loanAmount <= 0) return fail("Enter a loan amount greater than zero.");
  }

  let principal = loanAmount + financed;
  let rate = startingRate;
  let fixedPayment: number | undefined;
  let solvedPrice: number | null = null;
  const target = money(s.targetPayment);

  if (s.solve !== "payment") {
    if (target <= 0) return fail("Enter the payment per period you want to aim for.");
    if (s.type !== "fixedPrincipal") fixedPayment = target;
  }

  if (s.solve === "amount") {
    const i = periodicRate(rate, s.frequency, s.compounding);
    principal = solveAmount(target, i, periods, s.type, io);
    loanAmount = principal - financed;
    if (loanAmount <= 0) return fail("That payment is too small to borrow anything once the financed fee is covered.");
    if (s.amountMode === "price") {
      const price =
        s.downMode === "percent"
          ? num(s.down) >= 100
            ? null
            : roundHalfUp(loanAmount / (1 - Math.max(0, num(s.down)) / 100))
          : loanAmount + money(s.down);
      solvedPrice = price;
    }
  } else if (s.solve === "term") {
    const i = periodicRate(rate, s.frequency, s.compounding);
    const solved = solveTerm(principal, target, i, s.type, io, maxPeriods);
    if (solved === null) {
      const interest = roundHalfUp(principal * i);
      return fail(
        target <= interest
          ? "That payment does not cover the interest for the first period, so the balance would never go down. Raise the payment or lower the amount or rate."
          : `That payment would take more than ${MAX_TERM_YEARS} years to repay the loan.`,
      );
    }
    periods = solved;
  } else if (s.solve === "rate") {
    const solved = solveRate(principal, target, periods, s.frequency, s.compounding, s.type, io);
    if (solved === null) {
      return fail(
        "No interest rate between 0% and 200% gives that payment. The payment is either too small to repay the amount in this term even at 0%, or far too large.",
      );
    }
    rate = solved;
  }

  const lumpSums = s.lumps.filter((l) => isIsoDate(l.date) && num(l.amount) > 0).map((l) => ({ date: l.date, amount: money(l.amount) }));
  const rateChanges = s.rateChanges
    .filter((c) => isIsoDate(c.date) && num(c.rate, -1) >= 0 && num(c.rate) <= 100)
    .map((c) => ({ date: c.date, rate: num(c.rate) }));

  const spec: LoanSpec = {
    principal,
    annualRate: rate,
    periods,
    frequency: s.frequency,
    compounding: s.compounding,
    type: s.type,
    interestOnlyPeriods: io,
    startDate: s.startDate,
    fixedPayment,
    extraPerPeriod: money(s.extraPeriod),
    extraAnnual: money(s.extraAnnual),
    extraAnnualMonth: Math.min(12, Math.max(1, Math.round(num(s.extraAnnualMonth, 1)))),
    lumpSums,
    rateChanges,
    feePerPeriod: money(s.periodFee),
    taxPerPeriod: roundHalfUp(money(s.taxYear) / n),
    insurancePerPeriod: roundHalfUp(money(s.insuranceYear) / n),
    otherPerPeriod: roundHalfUp((money(s.otherMonth) * 12) / n),
  };

  const schedule = buildSchedule(spec);
  const hasExtras = spec.extraPerPeriod > 0 || spec.extraAnnual > 0 || lumpSums.length > 0;
  const base = hasExtras ? buildSchedule({ ...spec, extraPerPeriod: 0, extraAnnual: 0, lumpSums: [] }) : schedule;
  if (schedule.rows.length === 0) return fail("Enter a loan amount greater than zero.");
  if (schedule.paymentBelowInterest) {
    notes.push("In at least one period the payment was smaller than the interest due, so that period was treated as interest only.");
  }

  const rows = schedule.rows;
  const first = rows[0];
  const last = rows[rows.length - 1];
  let laterPayment: number | null = null;
  if (s.type === "interestOnly" && io > 0 && rows.length > io) laterPayment = rows[io].payment;
  if (s.type === "fixedPrincipal" && rows.length > 1) laterPayment = last.payment;

  const totalFees = upfrontFee + schedule.totals.fee;
  const baseLast = base.rows[base.rows.length - 1];
  const summary: Summary = {
    loanAmount,
    principal,
    rate,
    scheduledPeriods: periods,
    periods: rows.length,
    payment: first.payment,
    laterPayment,
    finalPayment: last.payment,
    feePerPeriod: spec.feePerPeriod,
    taxPerPeriod: spec.taxPerPeriod,
    insurancePerPeriod: spec.insurancePerPeriod,
    otherPerPeriod: spec.otherPerPeriod,
    outlayPerPeriod: first.payment + spec.feePerPeriod + spec.taxPerPeriod + spec.insurancePerPeriod + spec.otherPerPeriod,
    totalInterest: schedule.totals.interest,
    upfrontFee,
    totalFees,
    totalCost: loanAmount + schedule.totals.interest + totalFees,
    totalCharges: schedule.totals.tax + schedule.totals.insurance + schedule.totals.other,
    payoffDate: last.date,
    interestRatio: principal > 0 ? schedule.totals.interest / principal : 0,
    effective: effectiveCost(schedule, principal - upfrontFee, s.frequency),
    saved: hasExtras
      ? {
          interest: base.totals.interest - schedule.totals.interest,
          periods: base.rows.length - rows.length,
          // Weekly and bi-weekly payments are counted, not calendar months: two payments 14 days apart
          // can sit in different months, and several weekly ones in the same month.
          months:
            PERIODS_PER_YEAR[s.frequency] > 12
              ? Math.round(((base.rows.length - rows.length) * 12) / PERIODS_PER_YEAR[s.frequency])
              : monthsBetween(last.date, baseLast.date),
          basePayoffDate: baseLast.date,
          baseInterest: base.totals.interest,
        }
      : null,
  };

  return { ok: true, scenario, digits, spec, schedule, base, summary, solved: { kind: s.solve, price: solvedPrice }, notes };
}

/* ---------------------------------------------------------------------------------------------
 * Sharing and storage
 * ------------------------------------------------------------------------------------------- */

const FREQUENCIES: Frequency[] = ["monthly", "semimonthly", "biweekly", "weekly", "quarterly"];
const COMPOUNDINGS: Compounding[] = ["same", "monthly", "quarterly", "semiannual", "annual", "daily"];
const TYPES: RepaymentType[] = ["standard", "interestOnly", "fixedPrincipal"];
const SOLVES: SolveFor[] = ["payment", "amount", "term", "rate"];

const oneOf = <T extends string>(value: unknown, options: readonly T[], fallback: T): T =>
  options.includes(value as T) ? (value as T) : fallback;
const bounded = (value: unknown, fallback: number, min = 0, max = 1e13) => Math.min(max, Math.max(min, num(value, fallback)));

/** Rebuild a scenario from untrusted data (a shared link or old saved data), keeping only valid fields. */
export function sanitizeScenario(input: unknown, fallbackName = "Scenario"): Scenario {
  const d = defaultScenario(fallbackName);
  if (!input || typeof input !== "object") return d;
  const raw = input as Record<string, unknown>;
  const list = (value: unknown) => (Array.isArray(value) ? value.slice(0, 50) : []);
  return {
    id: newId(),
    name: typeof raw.name === "string" && raw.name.trim() ? raw.name.trim().slice(0, 40) : fallbackName,
    solve: oneOf(raw.solve, SOLVES, d.solve),
    amountMode: oneOf(raw.amountMode, ["loan", "price"] as const, d.amountMode),
    amount: bounded(raw.amount, d.amount),
    price: bounded(raw.price, d.price),
    downMode: oneOf(raw.downMode, ["amount", "percent"] as const, d.downMode),
    down: bounded(raw.down, d.down),
    rate: bounded(raw.rate, d.rate, 0, 100),
    termYears: bounded(raw.termYears, d.termYears, 0, MAX_TERM_YEARS),
    termMonths: bounded(raw.termMonths, d.termMonths, 0, 11),
    startDate: isIsoDate(raw.startDate) ? raw.startDate : d.startDate,
    frequency: oneOf(raw.frequency, FREQUENCIES, d.frequency),
    compounding: oneOf(raw.compounding, COMPOUNDINGS, d.compounding),
    type: oneOf(raw.type, TYPES, d.type),
    ioYears: bounded(raw.ioYears, d.ioYears, 0, MAX_TERM_YEARS),
    ioMonths: bounded(raw.ioMonths, d.ioMonths, 0, 11),
    targetPayment: bounded(raw.targetPayment, d.targetPayment),
    upfrontFee: bounded(raw.upfrontFee, 0),
    financeFee: raw.financeFee === true,
    periodFee: bounded(raw.periodFee, 0),
    taxYear: bounded(raw.taxYear, 0),
    insuranceYear: bounded(raw.insuranceYear, 0),
    otherMonth: bounded(raw.otherMonth, 0),
    extraPeriod: bounded(raw.extraPeriod, 0),
    extraAnnual: bounded(raw.extraAnnual, 0),
    extraAnnualMonth: Math.round(bounded(raw.extraAnnualMonth, 1, 1, 12)),
    lumps: list(raw.lumps)
      .filter((l): l is { date: string; amount: number } => !!l && typeof l === "object" && isIsoDate((l as DatedAmount).date))
      .map((l) => ({ id: newId(), date: l.date, amount: bounded(l.amount, 0) })),
    rateChanges: list(raw.rateChanges)
      .filter((c): c is { date: string; rate: number } => !!c && typeof c === "object" && isIsoDate((c as DatedRate).date))
      .map((c) => ({ id: newId(), date: c.date, rate: bounded(c.rate, 0, 0, 100) })),
  };
}

export interface SharedState {
  scenarios: Scenario[];
  currency: string;
  locale: string;
}

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(encoded: string): string {
  const binary = atob(encoded.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}

/** Pack scenarios into a URL-safe string. Only fields that differ from the defaults are kept. */
export function encodeShare(state: SharedState): string {
  const defaults = defaultScenario("", "") as unknown as Record<string, unknown>;
  const scenarios = state.scenarios.map((scenario) => {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(scenario)) {
      if (key === "id") continue;
      if (key === "lumps") {
        if (scenario.lumps.length) out.lumps = scenario.lumps.map(({ date, amount }) => ({ date, amount }));
      } else if (key === "rateChanges") {
        if (scenario.rateChanges.length) out.rateChanges = scenario.rateChanges.map(({ date, rate }) => ({ date, rate }));
      } else if (defaults[key] !== value) out[key] = value;
    }
    return out;
  });
  return toBase64Url(JSON.stringify({ v: 1, c: state.currency, l: state.locale, s: scenarios }));
}

export function decodeShare(encoded: string): SharedState | null {
  try {
    const data = JSON.parse(fromBase64Url(encoded)) as { v?: number; c?: unknown; l?: unknown; s?: unknown };
    if (!data || data.v !== 1 || !Array.isArray(data.s) || data.s.length === 0) return null;
    return {
      scenarios: data.s.slice(0, MAX_SCENARIOS).map((raw, index) => sanitizeScenario(raw, `Scenario ${"ABCD"[index]}`)),
      currency: typeof data.c === "string" ? data.c.slice(0, 8) : "USD",
      locale: typeof data.l === "string" ? data.l.slice(0, 16) : "auto",
    };
  } catch {
    return null;
  }
}
