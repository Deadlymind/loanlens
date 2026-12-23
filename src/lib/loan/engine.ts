import { PERIODS_PER_YEAR, parts, paymentDate, type Frequency } from "./dates";
import { roundHalfUp } from "./money";

export type Compounding = "same" | "monthly" | "quarterly" | "semiannual" | "annual" | "daily";
export type RepaymentType = "standard" | "interestOnly" | "fixedPrincipal";

const COMPOUNDS_PER_YEAR: Record<Exclude<Compounding, "same">, number> = {
  monthly: 12,
  quarterly: 4,
  semiannual: 2,
  annual: 1,
  daily: 365,
};

/**
 * The interest rate for one payment period.
 *
 * "same" divides the annual rate by the number of payments in a year (the usual convention for
 * loans whose interest compounds each time a payment is made). Any other setting first compounds
 * the annual rate at its stated frequency, then finds the per-payment rate that grows to the same
 * amount over a year: (1 + r/m)^(m/n) - 1. Semi-annual compounding with monthly payments is the
 * convention used for Canadian fixed-rate mortgages.
 */
export function periodicRate(annualPercent: number, frequency: Frequency, compounding: Compounding): number {
  const r = annualPercent / 100;
  const n = PERIODS_PER_YEAR[frequency];
  if (compounding === "same") return r / n;
  const m = COMPOUNDS_PER_YEAR[compounding];
  return Math.pow(1 + r / m, m / n) - 1;
}

/** Level payment per unit of principal, before rounding: i / (1 - (1 + i)^-n). */
export function annuityFactor(i: number, n: number): number {
  if (n <= 0) return 1;
  if (i === 0) return 1 / n;
  return i / -Math.expm1(-n * Math.log1p(i));
}

/** The level payment that repays `principal` (minor units) over `n` periods, rounded half up. */
export function levelPayment(principal: number, i: number, n: number): number {
  return roundHalfUp(principal * annuityFactor(i, n));
}

/** A loan whose payment is kept when the rate rises runs on until it is repaid. After this many years it counts as endless. */
export const LONGEST_YEARS = 100;

export interface LumpSum {
  date: string;
  amount: number;
}

export interface RateChange {
  date: string;
  /** New annual rate in percent. */
  rate: number;
  /** Whether the payment stays as it is and the end moves. Left out: what the loan does otherwise. */
  keepPayment?: boolean;
}

/** Everything the schedule needs. Amounts are whole minor units. */
export interface LoanSpec {
  principal: number;
  /** Annual rate in percent. */
  annualRate: number;
  /** Scheduled number of payments. */
  periods: number;
  frequency: Frequency;
  compounding: Compounding;
  type: RepaymentType;
  /** Number of interest-only payments at the start (interestOnly type). */
  interestOnlyPeriods: number;
  /** The day the loan starts. The first payment is one period later. */
  startDate: string;
  /** Use this level payment instead of calculating one (set by the "solve for" modes). */
  fixedPayment?: number;
  extraPerPeriod: number;
  extraAnnual: number;
  /** Calendar month (1 to 12) in which the annual extra is paid. */
  extraAnnualMonth: number;
  /** The regular and annual extras count from this day on. Left out: from the first payment. Lump sums have dates of their own. */
  extraFrom?: string;
  /** Regular extras paid before that day. Each amount counts from its own day until the next one. The annual extra counts from the first of them. */
  extraBefore?: readonly LumpSum[];
  lumpSums: LumpSum[];
  rateChanges: RateChange[];
  /** At a rate change after the start the payment stays as it is and the end moves. Otherwise the end stays and the payment changes. */
  keepPayment?: boolean;
  feePerPeriod: number;
  taxPerPeriod: number;
  insurancePerPeriod: number;
  otherPerPeriod: number;
}

export interface ScheduleRow {
  /** Payment number, starting at 1. */
  n: number;
  date: string;
  /** Annual rate in percent that applied to this period. */
  rate: number;
  /** Principal plus interest (extra payments and fees are separate). */
  payment: number;
  principal: number;
  interest: number;
  extra: number;
  fee: number;
  tax: number;
  insurance: number;
  other: number;
  balance: number;
}

export interface RateEvent {
  /** First payment calculated at the new rate. */
  period: number;
  /** Start of the first period at the new rate. */
  effective: string;
  /** Due date of the first payment at the new rate. */
  paymentDate: string;
  fromRate: number;
  toRate: number;
  fromPayment: number;
  toPayment: number;
}

export interface ScheduleTotals {
  payments: number;
  principal: number;
  interest: number;
  extra: number;
  fee: number;
  tax: number;
  insurance: number;
  other: number;
}

export interface Schedule {
  rows: ScheduleRow[];
  totals: ScheduleTotals;
  rateEvents: RateEvent[];
  /** True when a fixed payment was too small to cover a period's interest. */
  paymentBelowInterest: boolean;
  /** True when the payment was kept and no longer repays the loan. The rows then stop after LONGEST_YEARS. */
  neverEnds: boolean;
  /** The part of the lump sums that found nothing left to repay. */
  lumpsUnused: number;
}

export function emptyTotals(): ScheduleTotals {
  return { payments: 0, principal: 0, interest: 0, extra: 0, fee: 0, tax: 0, insurance: 0, other: 0 };
}

export function addToTotals(totals: ScheduleTotals, row: ScheduleRow): void {
  totals.payments += row.payment;
  totals.principal += row.principal;
  totals.interest += row.interest;
  totals.extra += row.extra;
  totals.fee += row.fee;
  totals.tax += row.tax;
  totals.insurance += row.insurance;
  totals.other += row.other;
}

/** What is left once a kept payment has been made. A rest of less than a twentieth of it is paid along with it. */
const restOf = (owed: number, principal: number, payment: number): number => (principal > 0 && owed - principal <= payment / 20 ? 0 : owed - principal);

/** How many payments of one size repay a balance. No more than `most`, for those that never do. */
function paymentsFor(balance: number, i: number, payment: number, most: number): number {
  let count = 0;
  for (let owed = balance; owed > 0 && count < most; count++) owed = restOf(owed, payment - roundHalfUp(owed * i), payment);
  return Math.max(1, count);
}

/** The first payment a loan would have at its starting rate. */
export function initialPayment(spec: LoanSpec): number {
  const periods = Math.max(1, Math.round(spec.periods));
  const i = periodicRate(spec.annualRate, spec.frequency, spec.compounding);
  const interest = roundHalfUp(spec.principal * i);
  if (spec.type === "fixedPrincipal") return Math.min(spec.principal, roundHalfUp(spec.principal / periods)) + interest;
  if (spec.type === "interestOnly" && spec.interestOnlyPeriods > 0) return interest;
  return spec.fixedPayment ?? levelPayment(spec.principal, i, periods);
}

/**
 * Build the amortization schedule.
 *
 * Each period: interest = balance x periodic rate, rounded half up to a whole minor unit; the
 * rest of the payment reduces the balance. Extra payments go straight to principal on the
 * payment date. The final payment is whatever clears the remaining balance, so the schedule
 * always ends at exactly zero.
 *
 * Extra payments never lower the regular payment. When a payment has to be recalculated (at a
 * rate change, or when an interest-only period ends) it is based on the balance the loan would
 * have had with no extra payments, so extras always shorten the loan instead.
 *
 * With `keepPayment` a rate change leaves the payment alone and the loan ends sooner or later than
 * planned. A rest of less than a twentieth of a payment is then paid along with the last one. A later
 * change that keeps the end keeps the one the loan would have by then.
 */
export function buildSchedule(spec: LoanSpec): Schedule {
  const periods = Math.max(1, Math.round(spec.periods));
  const io = spec.type === "interestOnly" ? Math.min(Math.max(0, Math.round(spec.interestOnlyPeriods)), periods - 1) : 0;
  const changes = [...spec.rateChanges].sort((a, b) => a.date.localeCompare(b.date));
  const lumps = [...spec.lumpSums].filter((l) => l.amount > 0).sort((a, b) => a.date.localeCompare(b.date));
  const { extraFrom = "" } = spec;
  const before = (spec.extraBefore ?? []).filter((one) => one.date < extraFrom).sort((a, b) => a.date.localeCompare(b.date));
  const annualFrom = before[0]?.date ?? extraFrom;

  const longest = Math.max(periods, LONGEST_YEARS * PERIODS_PER_YEAR[spec.frequency]);
  /** The number of the last payment, or null once a kept payment decides how long it takes. */
  let end: number | null = periods;

  let rate = spec.annualRate;
  let i = periodicRate(rate, spec.frequency, spec.compounding);
  let balance = Math.max(0, Math.round(spec.principal));
  const fixedPortion = spec.type === "fixedPrincipal" ? roundHalfUp(balance / periods) : 0;
  let level = spec.type === "standard" ? (spec.fixedPayment ?? levelPayment(balance, i, periods)) : 0;
  let previousPayment = initialPayment(spec);
  // The balance with no extra payments, used whenever the regular payment is recalculated.
  let scheduled = balance;

  let changeIndex = 0;
  let lumpIndex = 0;
  let annualPaidInYear = Number.NaN;
  let paymentBelowInterest = false;
  let lumpsUnused = 0;

  const rows: ScheduleRow[] = [];
  const totals = emptyTotals();
  const rateEvents: RateEvent[] = [];

  for (let k = 1; k <= (end ?? longest) && balance > 0; k++) {
    const periodStart = paymentDate(spec.startDate, spec.frequency, k - 1);
    const date = paymentDate(spec.startDate, spec.frequency, k);
    const amortizing = spec.type === "standard" || (spec.type === "interestOnly" && k > io);

    // A rate change applies to the first period that starts on or after its date.
    let fromRate: number | null = null;
    for (; changeIndex < changes.length && changes[changeIndex].date <= periodStart; changeIndex++) {
      const change = changes[changeIndex];
      if (change.rate === rate) continue;
      if (fromRate === null) fromRate = rate;
      // Up to the first day a change is no change yet: the loan begins with that rate.
      const keeps = amortizing && (change.keepPayment ?? (spec.keepPayment === true && change.date > spec.startDate));
      if (!keeps && end === null) end = k - 1 + paymentsFor(scheduled, i, level, longest - k + 1);
      rate = change.rate;
      i = periodicRate(rate, spec.frequency, spec.compounding);
      if (keeps) end = null;
      // Re-spread the remaining balance over the payments still scheduled.
      else if (amortizing && end !== null) level = levelPayment(scheduled, i, end - k + 1);
    }
    if (spec.type === "interestOnly" && k === io + 1) {
      // A payment that was solved for the starting rate no longer fits after a rate change: work it out again.
      level = (rate === spec.annualRate ? spec.fixedPayment : undefined) ?? levelPayment(scheduled, i, periods - io);
      end = periods;
    }

    const interest = roundHalfUp(balance * i);
    let principal: number;
    if (spec.type === "fixedPrincipal") principal = fixedPortion;
    else if (!amortizing) principal = 0;
    else {
      if (level < interest) paymentBelowInterest = true;
      principal = Math.max(0, level - interest);
    }
    // Final payment: clear whatever is left, whether that is a little more or less than usual.
    if (principal > balance || (end === null ? restOf(balance, principal, level) === 0 : k === end)) principal = balance;

    let wanted = date >= extraFrom ? spec.extraPerPeriod : (before.findLast((one) => one.date <= date)?.amount ?? 0);
    if (date >= annualFrom && spec.extraAnnual > 0) {
      // Paid once a year, on the first payment date in or after the chosen month. A quarterly loan may
      // have no payment in that month at all, and the extra must not be skipped for the whole year.
      const { year, month } = parts(date);
      const dueYear = month >= spec.extraAnnualMonth ? year : year - 1;
      const dueMonth = `${dueYear}-${String(spec.extraAnnualMonth).padStart(2, "0")}`;
      const since = annualFrom > spec.startDate ? annualFrom.slice(0, 7) : null;
      if (dueYear !== annualPaidInYear && (month === spec.extraAnnualMonth || (dueMonth > spec.startDate.slice(0, 7) && (since === null || dueMonth >= since)))) {
        wanted += spec.extraAnnual;
        annualPaidInYear = dueYear;
      }
    }
    let lump = 0;
    while (lumpIndex < lumps.length && lumps[lumpIndex].date <= date) {
      lump += lumps[lumpIndex].amount;
      lumpIndex++;
    }
    wanted += lump;
    const extra = Math.max(0, Math.min(balance - principal, wanted));
    lumpsUnused += Math.min(lump, wanted - extra);
    balance -= principal + extra;
    if (amortizing) scheduled = Math.max(0, scheduled - Math.max(0, level - roundHalfUp(scheduled * i)));

    const row: ScheduleRow = {
      n: k,
      date,
      rate,
      payment: principal + interest,
      principal,
      interest,
      extra,
      fee: spec.feePerPeriod,
      tax: spec.taxPerPeriod,
      insurance: spec.insurancePerPeriod,
      other: spec.otherPerPeriod,
      balance,
    };
    rows.push(row);
    addToTotals(totals, row);

    if (fromRate !== null) {
      rateEvents.push({
        period: k,
        effective: periodStart,
        paymentDate: date,
        fromRate,
        toRate: rate,
        fromPayment: previousPayment,
        toPayment: row.payment,
      });
    }
    previousPayment = row.payment;
  }

  for (; lumpIndex < lumps.length; lumpIndex++) lumpsUnused += lumps[lumpIndex].amount;

  return { rows, totals, rateEvents, paymentBelowInterest, neverEnds: balance > 0, lumpsUnused };
}

export interface YearRow extends ScheduleTotals {
  year: number;
  count: number;
  /** Balance after the last payment of the year. */
  balance: number;
}

/** Roll the schedule up by calendar year. */
export function rollupByYear(rows: ScheduleRow[]): YearRow[] {
  const years: YearRow[] = [];
  for (const row of rows) {
    const year = Number(row.date.slice(0, 4));
    let current = years[years.length - 1];
    if (!current || current.year !== year) {
      current = { year, count: 0, balance: row.balance, ...emptyTotals() };
      years.push(current);
    }
    addToTotals(current, row);
    current.count += 1;
    current.balance = row.balance;
  }
  return years;
}

export interface EffectiveCost {
  /** Rate per payment period, as a fraction. */
  periodic: number;
  /** Periodic rate times payments per year, in percent (the "APR" convention). */
  nominal: number;
  /** Periodic rate compounded over a year, in percent (the "APRC / EAR" convention). */
  effective: number;
}

/**
 * Estimate the yearly cost of the loan including fees.
 *
 * Finds the per-period rate at which the payments, extra payments and recurring loan fees are
 * worth exactly the money actually received (the principal minus up-front fees), then annualises
 * it. Periods are treated as equally long. Property tax, insurance and other charges are left
 * out because they are not a cost of borrowing.
 */
export function effectiveCost(schedule: Schedule, netProceeds: number, frequency: Frequency): EffectiveCost | null {
  if (netProceeds <= 0 || schedule.rows.length === 0) return null;
  const flows = schedule.rows.map((row) => row.payment + row.extra + row.fee);
  const presentValue = (j: number) => {
    let total = 0;
    let discount = 1;
    for (const flow of flows) {
      discount /= 1 + j;
      total += flow * discount;
    }
    return total;
  };
  if (presentValue(0) < netProceeds) return null;
  let low = 0;
  let high = 1;
  while (presentValue(high) > netProceeds && high < 1e6) high *= 2;
  for (let step = 0; step < 200; step++) {
    const mid = (low + high) / 2;
    if (presentValue(mid) > netProceeds) low = mid;
    else high = mid;
    if (high - low < 1e-14) break;
  }
  const periodic = (low + high) / 2;
  const n = PERIODS_PER_YEAR[frequency];
  return { periodic, nominal: periodic * n * 100, effective: (Math.pow(1 + periodic, n) - 1) * 100 };
}
