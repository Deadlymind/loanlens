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
  /** What the visitor calls it. Empty: the app names it after its letter, see `slot`. */
  name: string;
  /** 0 to 3 for the letters A to D. */
  slot: number;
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
  /** The first day on which the regular and annual extras count. Empty: from the first payment. */
  extraFrom: string;
  /** What was paid extra with each payment before that day: an amount and the day from which it counted. */
  extraEarlier: DatedAmount[];
  lumps: DatedAmount[];
  rateChanges: DatedRate[];
  /** What a rate change moves: the payment, or the end of the loan. */
  onRateChange: "payment" | "end";
}

export const MAX_SCENARIOS = 4;
/** Two messages below name this number. */
export const MAX_TERM_YEARS = 60;
export const MAX_NAME = 60;
/** Lump sums and rate changes, each. */
export const MAX_DATED = 20;

let counter = 0;
export function newId(): string {
  counter += 1;
  return `${Date.now().toString(36)}${counter.toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

/** Links from the old version leave out what equals these values: they must not change. */
export function defaultScenario(name = "Scenario A", startDate = todayIso()): Scenario {
  return {
    id: newId(),
    name,
    slot: 0,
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
    extraFrom: "",
    extraEarlier: [],
    lumps: [],
    rateChanges: [],
    onRateChange: "payment",
  };
}

/** Things worth knowing about a result, so that nothing typed in is dropped without a word. */
export type Note =
  /** A payment did not even cover the interest of its period. */
  | { kind: "belowInterest" }
  /** Rounding the payment to whole cents leaves this much for the last one. */
  | { kind: "bigLast"; payment: number; usual: number }
  /** Rounding the payment up ends the loan this many payments before the term is over. */
  | { kind: "endsEarly"; count: number }
  /** So much of the lump sums came too late or was more than what was left. */
  | { kind: "lumpsUnused"; amount: number }
  | { kind: "lumpBeforeStart"; date: string }
  | { kind: "rateBeforeStart"; date: string; rate: number }
  | { kind: "rateAfterEnd"; date: string }
  | { kind: "extraAfterEnd"; date: string };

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
  /** The smallest and the largest payment. The last is left out, because it differs by some cents in every loan, except where each one is smaller than the one before. */
  payments: { least: number; most: number };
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
  notes: Note[];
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

/** The extras as the schedule takes them. */
export function extrasOf(s: Scenario, digits: number): Pick<LoanSpec, "extraPerPeriod" | "extraAnnual" | "extraAnnualMonth" | "extraFrom" | "extraBefore"> {
  const money = (value: number) => Math.max(0, toMinor(num(value), digits));
  return {
    extraPerPeriod: money(s.extraPeriod),
    extraAnnual: money(s.extraAnnual),
    extraAnnualMonth: Math.min(12, Math.max(1, Math.round(num(s.extraAnnualMonth, 1)))),
    extraFrom: isIsoDate(s.extraFrom) ? s.extraFrom : undefined,
    extraBefore: s.extraEarlier.filter((one) => isIsoDate(one.date)).map((one) => ({ date: one.date, amount: money(one.amount) })),
  };
}

/** Turn the form into a schedule and a summary, or explain why it cannot be worked out. */
export function resolve(scenario: Scenario, digits: number): Resolved | Unresolved {
  const s = scenario;
  const fail = (error: string): Unresolved => ({ ok: false, scenario, error });
  const n = PERIODS_PER_YEAR[s.frequency];
  const money = (value: number) => Math.max(0, toMinor(num(value), digits));
  const notes: Note[] = [];

  if (!isIsoDate(s.startDate)) return fail("Enter a valid start date.");
  const startingRate = num(s.rate, -1);
  if (s.solve !== "rate" && (startingRate < 0 || startingRate > 100)) return fail("Enter an interest rate between 0% and 100%.");

  let periods = termPeriods(s.termYears, s.termMonths, s.frequency);
  const maxPeriods = MAX_TERM_YEARS * n;
  if (s.solve !== "term") {
    if (periods < 1) return fail("Enter a term of at least one payment period.");
    if (periods > maxPeriods) return fail("Enter a term of 60 years or less.");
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
          : "That payment would take more than 60 years to repay the loan.",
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
    ...extrasOf(s, digits),
    lumpSums,
    rateChanges,
    keepPayment: s.onRateChange === "end",
    feePerPeriod: money(s.periodFee),
    taxPerPeriod: roundHalfUp(money(s.taxYear) / n),
    insurancePerPeriod: roundHalfUp(money(s.insuranceYear) / n),
    otherPerPeriod: roundHalfUp((money(s.otherMonth) * 12) / n),
  };

  const schedule = buildSchedule(spec);
  const hasExtras = spec.extraPerPeriod > 0 || spec.extraAnnual > 0 || lumpSums.length > 0 || (spec.extraFrom !== undefined && s.extraEarlier.some((one) => one.amount > 0));
  if (schedule.rows.length === 0) return fail("Enter a loan amount greater than zero.");
  if (schedule.neverEnds) return fail("At the new rate the payment no longer covers the interest, so this loan would never end. Let the payment change with the rate, or add an extra payment.");
  const plain = hasExtras ? buildSchedule({ ...spec, extraPerPeriod: 0, extraAnnual: 0, extraBefore: [], lumpSums: [] }) : schedule;
  // With the payment kept, only the extras may be what brings the loan to an end. Then there is nothing to compare with.
  const base = plain.neverEnds ? schedule : plain;

  const rows = schedule.rows;
  const first = rows[0];
  const last = rows[rows.length - 1];
  const usual = rows.length > 1 ? rows[rows.length - 2].payment : last.payment;
  if (schedule.paymentBelowInterest) notes.push({ kind: "belowInterest" });
  if (last.payment > usual * 1.5 && !(s.type === "interestOnly" && periods - io === 1)) notes.push({ kind: "bigLast", payment: last.payment, usual });
  if (!hasExtras && spec.keepPayment !== true && s.solve !== "term" && rows.length < periods) notes.push({ kind: "endsEarly", count: periods - rows.length });
  if (schedule.lumpsUnused > 0) notes.push({ kind: "lumpsUnused", amount: schedule.lumpsUnused });
  for (const { date } of lumpSums) if (date < s.startDate) notes.push({ kind: "lumpBeforeStart", date });
  for (const change of rateChanges) {
    if (change.date < s.startDate) notes.push({ kind: "rateBeforeStart", date: change.date, rate: change.rate });
    // The last period starts one payment before the last date: from then on a new rate finds nothing to work on.
    else if (change.date > (rows.length > 1 ? rows[rows.length - 2].date : s.startDate)) notes.push({ kind: "rateAfterEnd", date: change.date });
  }
  if (spec.extraFrom && spec.extraFrom > last.date && (spec.extraPerPeriod > 0 || spec.extraAnnual > 0)) notes.push({ kind: "extraAfterEnd", date: spec.extraFrom });
  let laterPayment: number | null = null;
  if (s.type === "interestOnly" && io > 0 && rows.length > io) laterPayment = rows[io].payment;
  if (s.type === "fixedPrincipal" && rows.length > 1) laterPayment = last.payment;

  const payments = { least: first.payment, most: first.payment };
  for (const { payment } of rows.slice(1, s.type === "fixedPrincipal" ? undefined : -1)) {
    payments.least = Math.min(payments.least, payment);
    payments.most = Math.max(payments.most, payment);
  }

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
    payments,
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
    saved: hasExtras && !plain.neverEnds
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
export function sanitizeScenario(input: unknown, fallbackName = "Scenario", slot = 0): Scenario {
  const d = { ...defaultScenario(fallbackName), slot };
  if (!input || typeof input !== "object") return d;
  const raw = input as Record<string, unknown>;
  const list = (value: unknown) => (Array.isArray(value) ? value.slice(0, 50) : []);
  const amounts = (value: unknown): DatedAmount[] =>
    list(value)
      .filter((one): one is { date: string; amount: number } => !!one && typeof one === "object" && isIsoDate((one as DatedAmount).date))
      .map((one) => ({ id: newId(), date: one.date, amount: bounded(one.amount, 0) }));
  // Cut by characters, not by code units: half an emoji is no name.
  const name = typeof raw.name === "string" ? [...raw.name.trim()].slice(0, MAX_NAME).join("") : "";
  return {
    id: newId(),
    name: name || fallbackName,
    slot: Math.round(bounded(raw.slot, slot, 0, MAX_SCENARIOS - 1)),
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
    extraFrom: isIsoDate(raw.extraFrom) ? raw.extraFrom : "",
    extraEarlier: amounts(raw.extraEarlier),
    lumps: amounts(raw.lumps),
    rateChanges: list(raw.rateChanges)
      .filter((c): c is { date: string; rate: number } => !!c && typeof c === "object" && isIsoDate((c as DatedRate).date))
      .map((c) => ({ id: newId(), date: c.date, rate: bounded(c.rate, 0, 0, 100) })),
    onRateChange: oneOf(raw.onRateChange, ["payment", "end"] as const, d.onRateChange),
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
  const scenarios = state.scenarios.map((scenario, index) => {
    // The letter follows from the place in the list, unless loans were removed before it.
    const out: Record<string, unknown> = scenario.slot === index ? {} : { slot: scenario.slot };
    for (const [key, value] of Object.entries(scenario)) {
      if (key === "id" || key === "slot") continue;
      if (key === "lumps" || key === "extraEarlier") {
        if (scenario[key].length) out[key] = scenario[key].map(({ date, amount }) => ({ date, amount }));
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
      scenarios: data.s.slice(0, MAX_SCENARIOS).map((raw, index) => sanitizeScenario(raw, "", index)),
      currency: typeof data.c === "string" ? data.c.slice(0, 8) : "USD",
      locale: typeof data.l === "string" ? data.l.slice(0, 16) : "auto",
    };
  } catch {
    return null;
  }
}
