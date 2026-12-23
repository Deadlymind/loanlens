import { describe, expect, it } from "vitest";
import { extraToFinishBy, whatPays } from "./aim";
import type { Frequency } from "./dates";
import { buildSchedule, effectiveCost, type LoanSpec, rollupByYear, type Schedule } from "./engine";
import { refinance } from "./refinance";
import { rise } from "./rise";
import { sensitivity } from "./sensitivity";

/*
  Every figure on this page was worked out by another road than the app: whole cents as numbers of any length, the
  rate as a fraction, one plain loop, no line shared with the engine. The table in the README is taken from here.
*/
const loan = (change: Partial<LoanSpec> = {}): LoanSpec => ({
  principal: 200_000_00,
  annualRate: 6,
  periods: 360,
  frequency: "monthly",
  compounding: "same",
  type: "standard",
  interestOnlyPeriods: 0,
  startDate: "2027-01-01",
  extraPerPeriod: 0,
  extraAnnual: 0,
  extraAnnualMonth: 1,
  lumpSums: [],
  rateChanges: [],
  feePerPeriod: 0,
  taxPerPeriod: 0,
  insurancePerPeriod: 0,
  otherPerPeriod: 0,
  ...change,
});
const told = ({ rows, totals }: Schedule) => [rows.length, rows[0].payment, rows[rows.length - 1].payment, totals.interest, rows[rows.length - 1].date];
const plain = buildSchedule(loan());
const extra = buildSchedule(loan({ extraPerPeriod: 200_00 }));

describe("the loans of the README", () => {
  it("first and last payment, interest and end", () => {
    expect(told(plain)).toEqual([360, 1199_10, 1200_14, 231_677_04, "2057-01-01"]);
    expect(told(extra)).toEqual([252, 1199_10, 702_08, 151_876_18, "2048-01-01"]);
    expect(plain.totals.interest - extra.totals.interest).toBe(79_800_86);
    expect(extra.totals.extra).toBe(50_200_00);
    expect(extra.rows[0]).toMatchObject({ interest: 1000_00, principal: 199_10, extra: 200_00, balance: 199_600_90 });
    expect(extra.rows[2]).toMatchObject({ interest: 996_00 });
  });

  it("every frequency", () => {
    const every: [Frequency, number, unknown[]][] = [
      ["semimonthly", 720, [720, 599_28, 606_72, 231_489_04]],
      ["biweekly", 780, [780, 553_17, 544_67, 231_464_10]],
      ["weekly", 1560, [1560, 276_53, 260_03, 231_370_30]],
      ["quarterly", 120, [120, 3603_70, 3604_91, 232_445_21]],
    ];
    for (const [frequency, periods, figures] of every) expect(told(buildSchedule(loan({ frequency, periods }))).slice(0, 4), frequency).toEqual(figures);
  });

  it("no interest, and a loan of three payments", () => {
    expect(told(buildSchedule(loan({ annualRate: 0 }))).slice(0, 4)).toEqual([360, 555_56, 553_96, 0]);
    expect(buildSchedule(loan({ principal: 1000_00, annualRate: 12, periods: 3 })).rows.map((row) => row.payment)).toEqual([340_02, 340_02, 340_03]);
  });

  it("the yearly cost with 4,000 of fees taken off at the start", () => {
    // 196,000 is what 360 payments are worth at 0.515790 % a month, which is 6.189476 % a year or 6.368116 % compounded.
    const cost = effectiveCost(plain, 196_000_00, "monthly");
    expect(cost?.nominal).toBeCloseTo(6.189476, 5);
    expect(cost?.effective).toBeCloseTo(6.368116, 5);
  });

  it("adds the payments of a calendar year", () => {
    const years = rollupByYear(extra.rows);
    // The first payment is on 1 February 2027: eleven of them, and only one in the last year.
    expect(years[0]).toMatchObject({ year: 2027, count: 11, interest: 10_888_58, principal: 2301_52, extra: 2200_00, balance: 195_498_48 });
    expect(years[1]).toMatchObject({ year: 2028, count: 12, interest: 11_588_45, principal: 2800_75, extra: 2400_00, balance: 190_297_73 });
    expect(years.at(-1)).toMatchObject({ year: 2048, count: 1, interest: 3_49, principal: 698_59, extra: 0, balance: 0 });
  });

  it("the end of the month, also in a leap year", () => {
    const days = buildSchedule(loan({ startDate: "2027-01-31" })).rows.map((row) => row.date);
    expect(days.slice(0, 3)).toEqual(["2027-02-28", "2027-03-31", "2027-04-30"]);
    expect(days[12]).toBe("2028-02-29");
    // Every period counts as equally long, so the days change nothing about the money.
    expect(told(buildSchedule(loan({ startDate: "2028-02-29" }))).slice(0, 4)).toEqual(told(plain).slice(0, 4));
  });
});

describe("the tools of the calculator", () => {
  it("the extra for a certain day, to the cent", () => {
    expect(extraToFinishBy(loan(), "2047-01-20")).toMatchObject({ ok: true, extra: 233_77 });
    expect(buildSchedule(loan({ extraPerPeriod: 233_77 })).rows).toHaveLength(240);
    expect(buildSchedule(loan({ extraPerPeriod: 233_76 })).rows).toHaveLength(241);
    const aim = extraToFinishBy(loan(), "2043-01-01");
    expect(aim).toMatchObject({ ok: true, extra: 423_78 });
    if (aim.ok) expect(plain.totals.interest - aim.schedule.totals.interest).toBe(120_085_48);
  });

  it("what 1,400 a month is good for", () => {
    const answer = whatPays(loan(), 1400_00, 1199_10, 720);
    expect(answer).toMatchObject({ extra: 200_90, periods: 252 });
    expect(plain.totals.interest - (answer.schedule?.totals.interest ?? 0)).toBe(80_026_70);
  });

  it("higher rates after five years, with the end kept", () => {
    // The payment is worked out for the 300 payments left. With extras the loan is over sooner, at the same payment.
    const expected = [
      [plain, 0, 1, 1315_38, 116_28, 34_881_85, 360],
      [plain, 0, 2, 1436_42, 237_32, 71_192_83, 360],
      [plain, 0, 3, 1561_82, 362_72, 108_813_08, 360],
      [extra, 200_00, 1, 1315_38, 116_28, 15_213_67, 247],
      [extra, 200_00, 2, 1436_42, 237_32, 29_693_67, 242],
      [extra, 200_00, 3, 1561_82, 362_72, 43_305_60, 237],
    ] as const;
    for (const [base, extraPerPeriod, points, payment, more, moreInterest, count] of expected) {
      const found = rise(loan({ extraPerPeriod }), base, "2032-01-01", points, false);
      expect(found, `${extraPerPeriod} ${points}`).toMatchObject({ date: "2032-01-01", rate: 6 + points, payment, more, moreInterest });
      expect(found?.schedule.rows).toHaveLength(count);
    }
  });

  it("higher rates after five years, with the payment kept", () => {
    // Without extras two points more are too much: 8 % of 186,108.80 is 1,240.73 a month, and the debt never falls.
    const never = [2, 3].map((points) => rise(loan(), plain, "2032-01-01", points, true));
    expect(never[0]).toMatchObject({ payment: 1240_73, more: 41_63, schedule: { neverEnds: true, paymentBelowInterest: true } });
    expect(never[1]).toMatchObject({ payment: 1395_82, more: 196_72, schedule: { neverEnds: true } });
    // With 200 more each month it ends, but where the payment is short of the interest, the interest is paid.
    const expected = [
      [plain, 0, 1, 0, 126_357_68, 466, 453_22],
      [extra, 200_00, 1, 0, 36_370_39, 278, 695_87],
      [extra, 200_00, 2, 0, 93_510_79, 319, 473_17],
      [extra, 200_00, 3, 92_06, 185_051_13, 382, 998_99],
    ] as const;
    for (const [base, extraPerPeriod, points, more, moreInterest, count, last] of expected) {
      const found = rise(loan({ extraPerPeriod }), base, "2032-01-01", points, true);
      expect(found, `${extraPerPeriod} ${points}`).toMatchObject({ payment: 1199_10 + more, more, moreInterest, schedule: { neverEnds: false } });
      expect(found?.schedule.rows).toHaveLength(count);
      expect(found?.schedule.rows.at(-1)?.payment).toBe(last);
    }
  });

  it("a switch after five years: when it has paid for itself, and what is left at the end", () => {
    const to = (rate: number, periods: number, addCosts = false) => refinance(loan(), plain, { from: "2032-01-01", rate, periods, costs: 3000_00, addCosts });
    expect(to(5, 300)).toMatchObject({ made: 60, owed: 186_108_80, oldPayment: 1199_10, newPayment: 1087_97, pays: { count: 20, date: "2033-09-01" }, until: null, saves: 30_338_16 });
    // Five years longer: ahead from the same day on, behind again near the end, and dearer in all.
    expect(to(5, 360)).toMatchObject({ newPayment: 999_07, pays: { count: 20 }, until: { count: 322 }, saves: -2936_03 });
    expect(to(5, 300, true)).toMatchObject({ newPayment: 1105_51, pays: { count: 22 }, until: null, saves: 28_077_34 });
    expect(to(5.75, 360)).toMatchObject({ newPayment: 1086_08, pays: null, saves: -34_258_27 });
  });

  it("what one step of each input does to the interest", () => {
    const effects = sensitivity(loan({ extraPerPeriod: 200_00 }), extra, { amount: 200_000_00, upfrontFee: 0 }, 60);
    const of = (lever: string) => effects.find((one) => one.lever === lever);
    expect(of("extra")).toMatchObject({ step: 100_00, down: 30_662_01, up: -21_305_45 });
    expect(of("rate")).toMatchObject({ step: 1, down: -26_524_38, up: 26_128_93 });
    expect(of("amount")).toMatchObject({ step: 10, down: -20_013_74, up: 20_374_23 });
    expect(of("term")).toMatchObject({ step: 5, down: -19_372_79, up: 16_479_50 });
    expect(effects.map((one) => one.lever).slice(0, 4)).toEqual(["extra", "rate", "amount", "term"]);
  });
});
