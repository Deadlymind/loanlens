import { describe, expect, it } from "vitest";
import { PERIODS_PER_YEAR, type Frequency } from "./dates";
import { buildSchedule, initialPayment, levelPayment, periodicRate, type LoanSpec } from "./engine";
import { solveTerm } from "./solve";

/**
 * The same loans worked out a second time, in another way: as fractions of whole numbers with
 * BigInt. Nothing is rounded except where the bank rounds, and no line of the engine is used.
 */
const halfUp = (over: bigint, under: bigint) => (2n * over + under) / (2n * under);

/** "6.125" percent a year as a fraction for one period. */
function fraction(percent: string, perYear: number): { p: bigint; q: bigint } {
  const [whole, part = ""] = percent.split(".");
  return { p: BigInt(whole + part), q: 100n * 10n ** BigInt(part.length) * BigInt(perYear) };
}

/** P × i × (1 + i)^n ÷ ((1 + i)^n − 1), with i = p / q. */
function exactPayment(principal: bigint, p: bigint, q: bigint, n: number): bigint {
  if (p === 0n) return halfUp(principal, BigInt(n));
  const grown = (q + p) ** BigInt(n);
  return halfUp(principal * p * grown, q * (grown - q ** BigInt(n)));
}

function exactSchedule(principal: number, percent: string, perYear: number, n: number, extra = 0) {
  const { p, q } = fraction(percent, perYear);
  const payment = exactPayment(BigInt(principal), p, q, n);
  let balance = BigInt(principal);
  const rows: { interest: bigint; principal: bigint; extra: bigint; balance: bigint }[] = [];
  for (let k = 1; k <= n && balance > 0n; k++) {
    const interest = halfUp(balance * p, q);
    let part = payment > interest ? payment - interest : 0n;
    if (k === n || part > balance) part = balance;
    const more = balance - part < BigInt(extra) ? balance - part : BigInt(extra);
    balance -= part + more;
    rows.push({ interest, principal: part, extra: more, balance });
  }
  return { payment, rows };
}

const spec = (principal: number, percent: string, frequency: Frequency, periods: number, extraPerPeriod = 0): LoanSpec => ({
  principal,
  annualRate: Number(percent),
  periods,
  frequency,
  compounding: "same",
  type: "standard",
  interestOnlyPeriods: 0,
  startDate: "2026-01-15",
  extraPerPeriod,
  extraAnnual: 0,
  extraAnnualMonth: 1,
  lumpSums: [],
  rateChanges: [],
  feePerPeriod: 0,
  taxPerPeriod: 0,
  insurancePerPeriod: 0,
  otherPerPeriod: 0,
});

const loans: [string, number, string, Frequency, number, number][] = [
  ["a common mortgage", 200_000_00, "6", "monthly", 360, 0],
  ["the same with an extra", 200_000_00, "6", "monthly", 360, 200_00],
  ["no interest", 10_000_00, "0", "monthly", 37, 0],
  ["no interest, with an extra", 10_000_00, "0", "monthly", 37, 33_33],
  ["hardly any interest", 350_000_00, "0.01", "monthly", 240, 0],
  ["an odd rate", 187_654_32, "3.875", "monthly", 300, 0],
  ["three decimals", 99_999_99, "4.125", "semimonthly", 480, 12_34],
  ["every two weeks", 410_000_00, "5.49", "biweekly", 650, 0],
  ["every week for 60 years", 250_000_00, "7.35", "weekly", 3120, 0],
  ["quarterly", 1_000_000_00, "2.2", "quarterly", 80, 0],
  ["a card", 4_000_00, "29.99", "monthly", 36, 0],
  ["extreme, long", 200_000_00, "50", "monthly", 360, 0],
  ["100 percent, long", 200_000_00, "100", "monthly", 360, 0],
  ["100 percent, short", 1_000_00, "100", "monthly", 6, 0],
  ["one payment", 1_234_56, "9.9", "monthly", 1, 0],
  ["one cent", 1, "5", "monthly", 12, 0],
  ["a very large loan", 90_000_000_000_00, "4.5", "monthly", 360, 0],
];

describe("against a second calculation in exact fractions", () => {
  it.each(loans)("%s", (_name, principal, percent, frequency, periods, extra) => {
    const exact = exactSchedule(principal, percent, PERIODS_PER_YEAR[frequency], periods, extra);
    const ours = buildSchedule(spec(principal, percent, frequency, periods, extra));
    expect(levelPayment(principal, periodicRate(Number(percent), frequency, "same"), periods)).toBe(Number(exact.payment));
    expect(ours.rows.length).toBe(exact.rows.length);
    ours.rows.forEach((row, index) => {
      const other = exact.rows[index];
      expect([row.interest, row.principal, row.extra, row.balance], `payment ${row.n}`).toEqual([other.interest, other.principal, other.extra, other.balance].map(Number));
    });
    expect(ours.rows[ours.rows.length - 1].balance).toBe(0);
    expect(ours.totals.principal + ours.totals.extra).toBe(principal);
    expect(ours.neverEnds).toBe(false);
  });

  it("agrees on every payment between one and forty years, rate by rate", () => {
    for (const percent of ["0", "0.5", "1.99", "3.75", "6.5", "12", "24.9", "80"]) {
      const { p, q } = fraction(percent, 12);
      for (const n of [12, 59, 120, 241, 360, 480]) {
        for (const principal of [1_000_01, 77_777_77, 325_000_00]) {
          expect(levelPayment(principal, periodicRate(Number(percent), "monthly", "same"), n), `${principal} at ${percent}% over ${n}`).toBe(Number(exactPayment(BigInt(principal), p, q, n)));
        }
      }
    }
  });
});

describe("the term is the exact inverse of the payment", () => {
  it("finds the term again from the payment it leads to", () => {
    for (const percent of ["0", "2.5", "6", "13"]) {
      const { p, q } = fraction(percent, 12);
      const i = periodicRate(Number(percent), "monthly", "same");
      for (const n of [1, 12, 60, 180, 360]) {
        const payment = Number(exactPayment(200_000_00n, p, q, n));
        const term = solveTerm(200_000_00, payment, i, "standard", 0, 720) as number;
        // Not longer than the term it came from, and a payment less would cost more each time.
        expect(term, `${percent}% over ${n}`).toBe(n);
        if (n > 1) expect(Number(exactPayment(200_000_00n, p, q, n - 1))).toBeGreaterThan(payment);
      }
    }
  });

  it("does so with an interest-only start and with equal repayments", () => {
    const i = 0.005;
    // 100,000 interest-only for 24 months, then 96 level payments: 1,314.14 = 100,000 × 0.005 ÷ (1 − 1.005^−96)
    const level = Number(exactPayment(100_000_00n, 5n, 1000n, 96));
    expect(level).toBe(1314_14);
    expect(solveTerm(100_000_00, level, i, "interestOnly", 24, 720)).toBe(120);
    // 100,000 in 350 equal parts of 285.71, plus 500.00 interest the first time.
    const first = initialPayment({ ...spec(100_000_00, "6", "monthly", 350), type: "fixedPrincipal" });
    expect(first).toBe(785_71);
    expect(solveTerm(100_000_00, first, i, "fixedPrincipal", 0, 720)).toBe(350);
  });
});
