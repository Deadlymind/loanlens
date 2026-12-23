import { describe, expect, it } from "vitest";
import { addMonths, paymentDate, PERIODS_PER_YEAR, type Frequency } from "./dates";
import { buildSchedule, effectiveCost, levelPayment, periodicRate, rollupByYear, type LoanSpec, type Schedule } from "./engine";
import { roundHalfUp, toMinor, minorToPlain } from "./money";
import { solveAmount, solveRate, solveTerm, targetPaymentFor } from "./solve";

/** A plain loan in cents; override what a test needs. */
function spec(over: Partial<LoanSpec> = {}): LoanSpec {
  return {
    principal: 200_000_00,
    annualRate: 6,
    periods: 360,
    frequency: "monthly",
    compounding: "same",
    type: "standard",
    interestOnlyPeriods: 0,
    startDate: "2026-01-15",
    extraPerPeriod: 0,
    extraAnnual: 0,
    extraAnnualMonth: 1,
    lumpSums: [],
    rateChanges: [],
    feePerPeriod: 0,
    taxPerPeriod: 0,
    insurancePerPeriod: 0,
    otherPerPeriod: 0,
    ...over,
  };
}

/** Checks that hold for every schedule, whatever the inputs. */
function expectConsistent(schedule: Schedule, s: LoanSpec) {
  let balance = s.principal;
  for (const row of schedule.rows) {
    expect(Number.isInteger(row.payment) && Number.isInteger(row.interest) && Number.isInteger(row.principal)).toBe(true);
    expect(row.payment).toBe(row.principal + row.interest);
    expect(row.interest).toBe(roundHalfUp(balance * periodicRate(row.rate, s.frequency, s.compounding)));
    expect(row.principal).toBeGreaterThanOrEqual(0);
    expect(row.extra).toBeGreaterThanOrEqual(0);
    balance -= row.principal + row.extra;
    expect(row.balance).toBe(balance);
  }
  expect(schedule.rows[schedule.rows.length - 1].balance).toBe(0);
  expect(schedule.totals.principal + schedule.totals.extra).toBe(s.principal);
  expect(schedule.totals.payments).toBe(schedule.totals.principal + schedule.totals.interest);
}

describe("money", () => {
  it("rounds half up to whole minor units", () => {
    expect(roundHalfUp(61.5)).toBe(62);
    expect(roundHalfUp(61.49)).toBe(61);
    expect(roundHalfUp(12300 * 0.005)).toBe(62); // 61.5 exactly, however the product is stored
    expect(roundHalfUp(-2.5)).toBe(-3);
    expect(toMinor(1199.1, 2)).toBe(119910);
    expect(toMinor(0.285, 2)).toBe(29); // 0.285 is stored as 0.28499999...
    expect(toMinor(1500, 0)).toBe(1500);
    expect(minorToPlain(119910, 2)).toBe("1199.10");
    expect(minorToPlain(5, 2)).toBe("0.05");
    expect(minorToPlain(1500, 0)).toBe("1500");
    expect(minorToPlain(1234567, 3)).toBe("1234.567");
  });
});

describe("dates", () => {
  it("keeps the day of the month where it exists", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2028-01-31", 1)).toBe("2028-02-29");
    expect(paymentDate("2026-01-31", "monthly", 2)).toBe("2026-03-31");
    expect(paymentDate("2026-11-15", "monthly", 2)).toBe("2027-01-15");
  });
  it("steps each frequency", () => {
    expect(paymentDate("2026-01-15", "quarterly", 1)).toBe("2026-04-15");
    expect(paymentDate("2026-01-01", "biweekly", 1)).toBe("2026-01-15");
    expect(paymentDate("2026-01-01", "biweekly", 26)).toBe("2026-12-31");
    expect(paymentDate("2026-01-01", "weekly", 52)).toBe("2026-12-31");
    expect(paymentDate("2026-01-01", "semimonthly", 1)).toBe("2026-01-16");
    expect(paymentDate("2026-01-01", "semimonthly", 2)).toBe("2026-02-01");
    expect(paymentDate("2026-01-01", "semimonthly", 24)).toBe("2027-01-01");
  });
});

describe("level payment against published and hand-checked figures", () => {
  // Monthly figures are the ones printed in standard amortization tables. The others were worked
  // out separately with exact fraction arithmetic (P x i / (1 - (1 + i)^-n), i = rate / payments a year).
  const cases: [string, number, number, number, Frequency, number][] = [
    ["200,000 at 6% over 30 years", 200_000, 6, 30, "monthly", 1199.1],
    ["100,000 at 5% over 15 years", 100_000, 5, 15, "monthly", 790.79],
    ["250,000 at 4.5% over 30 years", 250_000, 4.5, 30, "monthly", 1266.71],
    ["300,000 at 7% over 30 years", 300_000, 7, 30, "monthly", 1995.91],
    ["20,000 at 5% over 5 years", 20_000, 5, 5, "monthly", 377.42],
    ["10,000 at 10% over 1 year", 10_000, 10, 1, "monthly", 879.16],
    ["200,000 at 6% over 30 years, semi-monthly", 200_000, 6, 30, "semimonthly", 599.28],
    ["200,000 at 6% over 30 years, bi-weekly", 200_000, 6, 30, "biweekly", 553.17],
    ["200,000 at 6% over 30 years, weekly", 200_000, 6, 30, "weekly", 276.53],
    ["200,000 at 6% over 30 years, quarterly", 200_000, 6, 30, "quarterly", 3603.7],
  ];
  for (const [name, amount, rate, years, frequency, expected] of cases) {
    it(name, () => {
      const periods = years * PERIODS_PER_YEAR[frequency];
      const s = spec({ principal: toMinor(amount, 2), annualRate: rate, periods, frequency });
      const schedule = buildSchedule(s);
      expect(schedule.rows[0].payment).toBe(toMinor(expected, 2));
      expect(schedule.rows).toHaveLength(periods);
      expectConsistent(schedule, s);
    });
  }

  it("uses semi-annual compounding the way Canadian mortgage tables do", () => {
    // 100,000 at 6% compounded semi-annually over 25 years: 639.81 a month.
    const s = spec({ principal: 100_000_00, periods: 300, compounding: "semiannual" });
    expect(periodicRate(6, "monthly", "semiannual")).toBeCloseTo(Math.pow(1.03, 1 / 6) - 1, 15);
    expect(buildSchedule(s).rows[0].payment).toBe(639_81);
    expectConsistent(buildSchedule(s), s);
  });

  it("converts other compounding periods to a per-payment rate", () => {
    expect(periodicRate(6, "monthly", "same")).toBeCloseTo(0.005, 15);
    expect(periodicRate(6, "monthly", "monthly")).toBeCloseTo(0.005, 15);
    expect(periodicRate(6, "quarterly", "monthly")).toBeCloseTo(Math.pow(1.005, 3) - 1, 15);
    expect(periodicRate(6, "monthly", "annual")).toBeCloseTo(Math.pow(1.06, 1 / 12) - 1, 15);
    expect(periodicRate(0, "weekly", "daily")).toBe(0);
  });
});

describe("standard schedule", () => {
  const s = spec();
  const schedule = buildSchedule(s);

  it("matches the first periods worked by hand", () => {
    // Period 1: 200,000.00 x 0.5% = 1,000.00 interest, 199.10 principal.
    expect(schedule.rows[0]).toMatchObject({ n: 1, date: "2026-02-15", interest: 1000_00, principal: 199_10, balance: 199_800_90 });
    // Period 2: 199,800.90 x 0.5% = 999.0045, rounded to 999.00.
    expect(schedule.rows[1]).toMatchObject({ interest: 999_00, principal: 200_10, balance: 199_600_80 });
  });

  it("stays within cents of the published balance after five years", () => {
    // Tables computed with an unrounded payment give 186,108.71. Rounding the payment down by a
    // tenth of a cent each month leaves the balance 9 cents higher.
    expect(schedule.rows[59].balance).toBe(186_108_80);
    expect(Math.abs(schedule.rows[59].balance - 186_108_71)).toBeLessThan(20);
  });

  it("adjusts the last payment so the balance ends at exactly zero", () => {
    const last = schedule.rows[359];
    expect(schedule.rows[358].balance).toBe(1194_17);
    expect(last).toMatchObject({ principal: 1194_17, interest: 5_97, payment: 1200_14, balance: 0, date: "2056-01-15" });
    // Unrounded tables give 231,676.38 of interest; this schedule gives 231,677.04.
    expect(schedule.totals.interest).toBe(231_677_04);
    expect(Math.abs(schedule.totals.interest - 231_676_38)).toBeLessThan(100);
    expectConsistent(schedule, s);
  });

  it("works a three-payment loan exactly as done by hand", () => {
    // 1,000 at 12% over 3 months: payment 340.02; interest 10.00, 6.70, 3.37.
    const small = spec({ principal: 1000_00, annualRate: 12, periods: 3 });
    const rows = buildSchedule(small).rows;
    expect(rows.map((r) => r.interest)).toEqual([10_00, 6_70, 3_37]);
    expect(rows.map((r) => r.principal)).toEqual([330_02, 333_32, 336_66]);
    expect(rows.map((r) => r.payment)).toEqual([340_02, 340_02, 340_03]);
    expect(rows.map((r) => r.balance)).toEqual([669_98, 336_66, 0]);
  });

  it("handles a zero rate", () => {
    const zero = spec({ principal: 1000_00, annualRate: 0, periods: 3 });
    const rows = buildSchedule(zero).rows;
    expect(rows.map((r) => r.payment)).toEqual([333_33, 333_33, 333_34]);
    expect(buildSchedule(zero).totals.interest).toBe(0);
  });

  it("makes the last payment smaller when rounding went the other way", () => {
    // 100,000 at 5% over 15 years: 790.79 is rounded down from 790.7936, so the last payment is larger;
    // 300,000 at 7% is rounded up from 1,995.9075, so the last payment is smaller.
    const up = buildSchedule(spec({ principal: 300_000_00, annualRate: 7 }));
    expect(up.rows[359].payment).toBeLessThan(1995_91);
    expect(up.rows[359].balance).toBe(0);
    const down = buildSchedule(spec({ principal: 100_000_00, annualRate: 5, periods: 180 }));
    expect(down.rows[179].payment).toBeGreaterThan(790_79);
    expect(down.rows[179].balance).toBe(0);
  });

  it("works in currencies with no minor unit", () => {
    // 30,000,000 yen at 1.5% over 35 years: 91,855 a month (91,855.36 before rounding).
    const yen = spec({ principal: 30_000_000, annualRate: 1.5, periods: 420 });
    const out = buildSchedule(yen);
    expect(out.rows[0].payment).toBe(91_855);
    expectConsistent(out, yen);
  });
});

describe("interest-only, then amortizing", () => {
  const s = spec({ type: "interestOnly", interestOnlyPeriods: 60 });
  const schedule = buildSchedule(s);
  it("charges interest only, then the payment for the remaining term", () => {
    expect(schedule.rows.slice(0, 60).every((r) => r.payment === 1000_00 && r.principal === 0 && r.balance === 200_000_00)).toBe(true);
    // 200,000 at 6% over the remaining 25 years: 1,288.60.
    expect(schedule.rows[60].payment).toBe(1288_60);
    expect(schedule.rows[60]).toMatchObject({ interest: 1000_00, principal: 288_60 });
    expect(schedule.rows).toHaveLength(360);
    expectConsistent(schedule, s);
  });
});

describe("fixed principal", () => {
  const s = spec({ principal: 120_000_00, periods: 120, type: "fixedPrincipal" });
  const schedule = buildSchedule(s);
  it("repays the same principal each period with declining payments", () => {
    expect(schedule.rows.every((r) => r.principal === 1000_00)).toBe(true);
    expect(schedule.rows[0].payment).toBe(1600_00); // 1,000 + 120,000 x 0.5%
    expect(schedule.rows[1].payment).toBe(1595_00);
    expect(schedule.rows[119].payment).toBe(1005_00);
    // Interest is 5.00 x (120 + 119 + ... + 1) = 5.00 x 7,260.
    expect(schedule.totals.interest).toBe(36_300_00);
    expectConsistent(schedule, s);
  });
  it("puts the rounding remainder in the last payment", () => {
    const odd = spec({ principal: 1000_00, periods: 3, type: "fixedPrincipal", annualRate: 0 });
    expect(buildSchedule(odd).rows.map((r) => r.principal)).toEqual([333_33, 333_33, 333_34]);
  });
});

describe("extra payments", () => {
  it("shortens the loan by the number of payments the formula predicts", () => {
    const s = spec({ extraPerPeriod: 100_00 });
    const schedule = buildSchedule(s);
    const base = buildSchedule(spec());
    // n = -ln(1 - P i / payment) / ln(1 + i) with payment 1,299.10
    const predicted = Math.ceil(-Math.log(1 - (200_000 * 0.005) / 1299.1) / Math.log(1.005));
    expect(predicted).toBe(295);
    expect(schedule.rows).toHaveLength(predicted);
    expect(schedule.totals.interest).toBeLessThan(base.totals.interest);
    expect(schedule.totals.extra).toBeLessThanOrEqual(100_00 * 295);
    expectConsistent(schedule, s);
  });

  it("applies a lump sum on the first payment date on or after its date", () => {
    const s = spec({ lumpSums: [{ date: "2026-06-20", amount: 10_000_00 }] });
    const rows = buildSchedule(s).rows;
    expect(rows[4]).toMatchObject({ date: "2026-06-15", extra: 0 });
    expect(rows.findIndex((r) => r.extra > 0)).toBe(5); // payment 6, due 15 July
    expect(rows[5]).toMatchObject({ date: "2026-07-15", extra: 10_000_00 });
    expectConsistent(buildSchedule(s), s);
  });

  it("pays the annual extra once a year in the chosen month", () => {
    const s = spec({ frequency: "weekly", periods: 1560, extraAnnual: 1000_00, extraAnnualMonth: 3 });
    const rows = buildSchedule(s).rows;
    const paid = rows.filter((r) => r.extra > 0);
    expect(paid.every((r) => r.date.slice(5, 7) === "03")).toBe(true);
    expect(new Set(paid.map((r) => r.date.slice(0, 4))).size).toBe(paid.length);
    expect(paid[0].date).toBe("2026-03-05");
    expectConsistent(buildSchedule(s), s);
  });

  it("never pays more than the balance", () => {
    const s = spec({ principal: 5000_00, periods: 12, lumpSums: [{ date: "2026-03-01", amount: 50_000_00 }] });
    const schedule = buildSchedule(s);
    expect(schedule.rows).toHaveLength(2);
    expect(schedule.rows[1].balance).toBe(0);
    expectConsistent(schedule, s);
  });
});

describe("rate changes", () => {
  it("re-spreads the balance over the remaining payments at the new rate", () => {
    const s = spec({ rateChanges: [{ date: "2031-01-15", rate: 7 }] });
    const schedule = buildSchedule(s);
    expect(schedule.rows[59]).toMatchObject({ date: "2031-01-15", rate: 6, balance: 186_108_80 });
    // 186,108.80 at 7% over the remaining 300 payments: 1,315.38.
    expect(schedule.rows[60]).toMatchObject({ rate: 7, payment: 1315_38 });
    expect(schedule.rateEvents).toEqual([
      { period: 61, effective: "2031-01-15", paymentDate: "2031-02-15", fromRate: 6, toRate: 7, fromPayment: 1199_10, toPayment: 1315_38 },
    ]);
    expect(schedule.rows).toHaveLength(360);
    expectConsistent(schedule, s);
  });

  it("applies several changes in date order and ignores repeats of the current rate", () => {
    const s = spec({
      rateChanges: [
        { date: "2036-01-15", rate: 5 },
        { date: "2031-01-15", rate: 7 },
        { date: "2033-01-15", rate: 7 },
      ],
    });
    const schedule = buildSchedule(s);
    expect(schedule.rateEvents.map((e) => [e.period, e.toRate])).toEqual([
      [61, 7],
      [121, 5],
    ]);
    expect(schedule.rateEvents[1].toPayment).toBeLessThan(schedule.rateEvents[1].fromPayment);
    expectConsistent(schedule, s);
  });

  it("keeps the recalculated payment the same whether or not extra payments were made", () => {
    const changes = [{ date: "2031-01-15", rate: 7 }];
    const plain = buildSchedule(spec({ rateChanges: changes }));
    const s = spec({ rateChanges: changes, extraPerPeriod: 100_00, lumpSums: [{ date: "2028-03-01", amount: 10_000_00 }] });
    const extras = buildSchedule(s);
    // Extras shorten the loan; they do not shrink the payment at the rate change.
    expect(extras.rows[60].payment).toBe(plain.rows[60].payment);
    expect(extras.rateEvents[0]).toMatchObject({ fromPayment: 1199_10, toPayment: 1315_38 });
    expect(extras.rows.length).toBeLessThan(plain.rows.length - 60);
    expect(extras.totals.interest).toBeLessThan(plain.totals.interest);
    expectConsistent(extras, s);
  });

  it("bases the payment after an interest-only period on the scheduled balance", () => {
    const plain = buildSchedule(spec({ type: "interestOnly", interestOnlyPeriods: 60 }));
    const s = spec({ type: "interestOnly", interestOnlyPeriods: 60, extraPerPeriod: 200_00 });
    const extras = buildSchedule(s);
    expect(extras.rows[0]).toMatchObject({ interest: 1000_00, principal: 0, extra: 200_00, balance: 199_800_00 });
    expect(extras.rows[1].interest).toBe(999_00);
    expect(extras.rows[60].payment).toBe(plain.rows[60].payment);
    expect(extras.rows.length).toBeLessThan(360);
    expectConsistent(extras, s);
  });

  it("changes the interest but not the principal on a fixed-principal loan", () => {
    const s = spec({ principal: 120_000_00, periods: 120, type: "fixedPrincipal", rateChanges: [{ date: "2027-01-15", rate: 12 }] });
    const schedule = buildSchedule(s);
    // After 12 payments the balance is 108,000: interest goes from 540.00 to 1,080.00.
    expect(schedule.rows[12]).toMatchObject({ principal: 1000_00, interest: 1080_00 });
    expect(schedule.rateEvents[0]).toMatchObject({ fromPayment: 1545_00, toPayment: 2080_00 });
    expectConsistent(schedule, s);
  });
});

describe("solve for", () => {
  const i = 0.005;
  it("finds the amount a payment supports", () => {
    // The worth of 360 payments today, added up one by one: 1,199.10 ÷ 1.005 + 1,199.10 ÷ 1.005² + …
    const worth = (payment: number, count: number) => Array.from({ length: count }, (_, k) => payment / 1.005 ** (k + 1)).reduce((sum, one) => sum + one, 0);
    expect(solveAmount(1199_10, i, 360, "standard", 0)).toBe(Math.round(worth(1199_10, 360)));
    expect(solveAmount(1199_10, i, 360, "standard", 0)).toBe(199_999_82);
    expect(solveAmount(1000_00, i, 360, "standard", 0)).toBe(166_791_61);
    // Equal repayments: first payment = P / 120 + P x 0.5% = 1,600 for 120,000.
    expect(solveAmount(1600_00, i, 120, "fixedPrincipal", 0)).toBe(120_000_00);
    // Without interest it is what is paid, and nothing more.
    expect(solveAmount(150_00, 0, 12, "standard", 0)).toBe(1800_00);
  });

  it("never needs more than the payment it was asked for", () => {
    for (const payment of [1, 99, 340_02, 1199_10, 98_765_43])
      for (const periods of [1, 2, 3, 12, 180, 360, 720])
        for (const rate of [0, 0.0001, i, 0.02, 0.25])
          for (const type of ["standard", "fixedPrincipal"] as const) {
            const amount = solveAmount(payment, rate, periods, type, 0);
            expect(targetPaymentFor(amount, rate, periods, type, 0), `${payment} ${periods} ${rate} ${type}`).toBeLessThanOrEqual(payment);
          }
  });

  it("finds the term a payment needs", () => {
    expect(solveTerm(200_000_00, 1199_11, i, "standard", 0, 3120)).toBe(360);
    expect(solveTerm(200_000_00, 1299_10, i, "standard", 0, 3120)).toBe(295);
    expect(solveTerm(120_000_00, 1600_00, i, "fixedPrincipal", 0, 3120)).toBe(120);
    expect(solveTerm(1200_00, 100_00, 0, "standard", 0, 3120)).toBe(12);
    // 1,000.00 is exactly the interest, so the balance never falls.
    expect(solveTerm(200_000_00, 1000_00, i, "standard", 0, 3120)).toBeNull();
  });

  it("finds the rate by bisection", () => {
    expect(solveRate(200_000_00, 1199_10, 360, "monthly", "same", "standard", 0)).toBeCloseTo(6, 3);
    expect(solveRate(100_000_00, 639_81, 300, "monthly", "semiannual", "standard", 0)).toBeCloseTo(6, 3);
    expect(solveRate(1200_00, 100_00, 12, "monthly", "same", "standard", 0)).toBeCloseTo(0, 3);
    expect(solveRate(1200_00, 50_00, 12, "monthly", "same", "standard", 0)).toBeNull();
  });

  it("clears the loan when the solved term is used with the chosen payment", () => {
    const s = spec({ periods: 295, fixedPayment: 1299_10 });
    const schedule = buildSchedule(s);
    expect(schedule.rows).toHaveLength(295);
    expect(schedule.rows[294].payment).toBeLessThanOrEqual(1299_10);
    expectConsistent(schedule, s);
  });
});

describe("effective annual cost", () => {
  it("equals the loan's own rate when there are no fees", () => {
    const cost = effectiveCost(buildSchedule(spec()), 200_000_00, "monthly")!;
    expect(cost.nominal).toBeCloseTo(6, 3);
    expect(cost.effective).toBeCloseTo((Math.pow(1.005, 12) - 1) * 100, 3);
  });

  it("rises when fees reduce the money received", () => {
    // 4,000 of fees on 200,000 at 6% over 30 years is the textbook "about 6.19% APR" case.
    const schedule = buildSchedule(spec());
    const cost = effectiveCost(schedule, 196_000_00, "monthly")!;
    expect(cost.nominal).toBeGreaterThan(6.18);
    expect(cost.nominal).toBeLessThan(6.2);
    // The solved rate discounts the payments back to the money received.
    let pv = 0;
    schedule.rows.forEach((row, k) => (pv += row.payment / Math.pow(1 + cost.periodic, k + 1)));
    expect(Math.abs(pv - 196_000_00)).toBeLessThan(1);
  });

  it("counts recurring loan fees but not tax or insurance", () => {
    const withFee = effectiveCost(buildSchedule(spec({ feePerPeriod: 10_00 })), 200_000_00, "monthly")!;
    const withTax = effectiveCost(buildSchedule(spec({ taxPerPeriod: 300_00, insurancePerPeriod: 80_00 })), 200_000_00, "monthly")!;
    expect(withFee.nominal).toBeGreaterThan(6.05);
    expect(withTax.nominal).toBeCloseTo(6, 3);
  });
});

describe("yearly roll-up", () => {
  it("adds up to the schedule totals", () => {
    const schedule = buildSchedule(spec({ extraPerPeriod: 50_00, feePerPeriod: 5_00 }));
    const years = rollupByYear(schedule.rows);
    expect(years[0]).toMatchObject({ year: 2026, count: 11 });
    const sum = (key: "interest" | "principal" | "extra" | "fee" | "payments") => years.reduce((total, y) => total + y[key], 0);
    expect(sum("interest")).toBe(schedule.totals.interest);
    expect(sum("principal")).toBe(schedule.totals.principal);
    expect(sum("extra")).toBe(schedule.totals.extra);
    expect(sum("fee")).toBe(schedule.totals.fee);
    expect(years[years.length - 1].balance).toBe(0);
  });
});
