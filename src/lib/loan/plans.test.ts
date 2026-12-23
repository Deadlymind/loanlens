import { describe, expect, it } from "vitest";
import { extraToFinishBy, whatPays } from "./aim";
import { buildSchedule, type LoanSpec } from "./engine";
import { refinance } from "./refinance";
import { rateOn, rise, shifted } from "./rise";
import { sensitivity } from "./sensitivity";

/** 1,200.00 in twelve payments of 100.00 without interest: every answer can be worked out in the head. */
const plain: LoanSpec = {
  principal: 1200_00,
  annualRate: 0,
  periods: 12,
  frequency: "monthly",
  compounding: "same",
  type: "standard",
  interestOnlyPeriods: 0,
  startDate: "2026-01-01",
  extraPerPeriod: 0,
  extraAnnual: 0,
  extraAnnualMonth: 1,
  lumpSums: [],
  rateChanges: [],
  feePerPeriod: 0,
  taxPerPeriod: 0,
  insurancePerPeriod: 0,
  otherPerPeriod: 0,
};
const mortgage: LoanSpec = { ...plain, principal: 200_000_00, annualRate: 6, periods: 360 };
/** 100.00 off the loan every month at 1 percent: the interest is 12, 11, 10 … 1, in all 78.00. */
const falling: LoanSpec = { ...plain, type: "fixedPrincipal", annualRate: 12 };

describe("free of it by a day", () => {
  it("finds the smallest extra to the cent", () => {
    // Six payments of 200.00 instead of twelve of 100.00.
    const aim = extraToFinishBy(plain, "2026-07-01");
    expect(aim).toMatchObject({ ok: true, extra: 100_00 });
    // Seven payments: 1,200 ÷ 7 = 171.43, rounded up to the next cent.
    expect(extraToFinishBy(plain, "2026-08-31")).toMatchObject({ ok: true, extra: 71_43 });
  });

  it("asks for nothing when the loan ends by then anyway", () => {
    expect(extraToFinishBy(plain, "2027-01-01")).toMatchObject({ ok: true, extra: 0 });
    expect(extraToFinishBy(plain, "2030-01-01")).toMatchObject({ ok: true, extra: 0 });
  });

  it("says so when no extra is large enough", () => {
    expect(extraToFinishBy(plain, "2026-01-31")).toEqual({ ok: false, earliest: "2026-02-01" });
    // An extra that only counts from June on cannot end the loan in May.
    expect(extraToFinishBy({ ...plain, extraFrom: "2026-06-01" }, "2026-05-01")).toEqual({ ok: false, earliest: "2026-06-01" });
  });

  it("agrees with the payment formula on a mortgage", () => {
    // 200,000 over 240 months at 0.5% needs 1,432.862… a month, so at least 1,432.87: 233.77 more than 1,199.10.
    const aim = extraToFinishBy(mortgage, "2046-01-01");
    if (!aim.ok) throw new Error("out of reach");
    expect(aim.extra).toBe(233_77);
    expect(aim.schedule.rows).toHaveLength(240);
    expect(buildSchedule({ ...mortgage, extraPerPeriod: 233_76 }).rows).toHaveLength(241);
  });
});

describe("what a payment is good for", () => {
  it("works out the extra, the term and the amount", () => {
    const answer = whatPays(plain, 150_00, 100_00, 720);
    expect(answer).toMatchObject({ extra: 50_00, periods: 8, amount: 1800_00 });
    expect(answer.schedule?.rows).toHaveLength(8);
  });

  it("has no schedule for a payment below the regular one", () => {
    const answer = whatPays(mortgage, 1000_00, 1199_10, 720);
    expect(answer.extra).toBe(-199_10);
    expect(answer.schedule).toBeNull();
    // 1,000.00 is exactly the first interest, so the debt would never go down.
    expect(answer.periods).toBeNull();
    // 1,000 ÷ 0.0059955 = 166,791.61: what 360 payments of 1,000.00 repay.
    expect(answer.amount).toBe(166_791_61);
  });
});

describe("extras that start later", () => {
  it("counts regular extras from the day on", () => {
    const rows = buildSchedule({ ...plain, extraPerPeriod: 50_00, extraFrom: "2026-04-01" }).rows;
    expect(rows.slice(0, 4).map((row) => row.extra)).toEqual([0, 0, 50_00, 50_00]);
    // 200 paid in two months, 1,000 left at 150 a month: seven more payments.
    expect(rows).toHaveLength(9);
    expect(rows[8]).toMatchObject({ principal: 100_00, extra: 0, balance: 0 });
  });

  it("pays the annual extra only when its month comes after the day", () => {
    const long: LoanSpec = { ...plain, principal: 12_000_00, periods: 120, extraAnnual: 500_00, extraAnnualMonth: 3 };
    const paid = (from?: string) => buildSchedule({ ...long, extraFrom: from }).rows.filter((row) => row.extra > 0).map((row) => row.date)[0];
    expect(paid()).toBe("2026-03-01");
    expect(paid("2026-06-15")).toBe("2027-03-01");
    expect(paid("2027-03-01")).toBe("2027-03-01");
  });

  it("reports the part of a lump sum that nothing is left for", () => {
    const lumpSums = [{ date: "2026-03-01", amount: 5000_00 }, { date: "2028-01-01", amount: 10_00 }];
    const schedule = buildSchedule({ ...plain, lumpSums });
    // Two payments of 100 and 1,000 of the lump sum repay 1,200. 4,000 and the later 10 are not needed.
    expect(schedule.rows).toHaveLength(2);
    expect(schedule.lumpsUnused).toBe(4010_00);
  });
});

describe("rising rates", () => {
  const later: LoanSpec = { ...plain, rateChanges: [] };
  const base = buildSchedule(later);

  it("spreads what is left over the payments still to come", () => {
    // 600.00 left after six payments, now at 1% a month: 600 × 0.01 ÷ (1 − 1.01^−6) = 103.53.
    const risen = rise(later, base, "2026-07-01", 12, false);
    expect(risen).toMatchObject({ rate: 12, payment: 103_53, more: 3_53 });
    expect(risen?.schedule.rows).toHaveLength(12);
  });

  it("keeps the payment and moves the end instead", () => {
    // By hand: 6.00, 5.06, 4.11, 3.15, 2.18, 1.21 and 0.22 interest, and a thirteenth payment of 21.93.
    const risen = rise(later, base, "2026-07-01", 12, true);
    expect(risen?.schedule.rows.slice(6).map((row) => row.interest)).toEqual([6_00, 5_06, 4_11, 3_15, 2_18, 1_21, 22]);
    expect(risen?.schedule.rows[12]).toMatchObject({ payment: 21_93, balance: 0 });
    expect(risen).toMatchObject({ more: 0, moreInterest: 21_93 });
  });

  it("knows a loan that no longer ends", () => {
    const start = buildSchedule(mortgage);
    // 200,000 at 9% costs 1,500 a month in interest alone, more than the payment of 1,199.10.
    expect(rise(mortgage, start, "2026-01-01", 3, true)?.schedule.neverEnds).toBe(true);
    expect(rise(mortgage, start, "2026-01-01", 3, false)?.schedule.neverEnds).toBe(false);
  });

  it("lets an unchanged rate end the loan as before, with the crumbs in the last payment", () => {
    const start = buildSchedule(mortgage);
    const kept = buildSchedule({ ...mortgage, keepPayment: true, rateChanges: [{ date: "2027-01-01", rate: 6 }] });
    expect(kept.rows).toHaveLength(360);
    expect(kept.totals).toEqual(start.totals);
  });

  it("moves changes that were planned already along with it", () => {
    const planned: LoanSpec = { ...mortgage, rateChanges: [{ date: "2028-01-01", rate: 7 }, { date: "2032-01-01", rate: 5.5 }] };
    expect(rateOn(planned, "2027-12-31")).toBe(6);
    expect(rateOn(planned, "2028-01-01")).toBe(7);
    expect(shifted(planned, "2030-01-01", 2, true)).toEqual([
      { date: "2028-01-01", rate: 7 },
      { date: "2030-01-01", rate: 9, keepPayment: true },
      { date: "2032-01-01", rate: 7.5, keepPayment: true },
    ]);
    // A falling rate stops at zero.
    expect(shifted(plain, "2026-05-01", -2, false)).toEqual([{ date: "2026-05-01", rate: 0, keepPayment: false }]);
  });

  it("leaves alone what an earlier change did to the payment", () => {
    // In whole cents and exact fractions: 1,324.81 a month from 2028 on, at 7%. That is the payment that stays.
    const changed: LoanSpec = { ...mortgage, rateChanges: [{ date: "2028-01-01", rate: 7 }] };
    const start = buildSchedule(changed);
    const risen = rise(changed, start, "2030-01-01", 1, true);
    expect(risen).toMatchObject({ rate: 8, payment: 1324_81, more: 0, moreInterest: 212_643_97 });
    expect(risen?.schedule.rows.slice(0, 48)).toEqual(start.rows.slice(0, 48));
    expect(risen?.schedule.rows).toHaveLength(521);
    expect(risen?.schedule.rows[520]).toMatchObject({ payment: 669_75, balance: 0 });
  });

  it("keeps the end that a kept payment has led to", () => {
    // 1,199.10 at 7% from 2028 on takes 534 payments. One point more from 2030 on, over the same 534: 1,342.10.
    const changed: LoanSpec = { ...mortgage, keepPayment: true, rateChanges: [{ date: "2028-01-01", rate: 7 }] };
    const start = buildSchedule(changed);
    expect(start.rows).toHaveLength(534);
    const risen = rise(changed, start, "2030-01-01", 1, false);
    expect(risen).toMatchObject({ payment: 1342_10, more: 143_00, moreInterest: 70_246_82 });
    expect(risen?.schedule.rows).toHaveLength(534);
  });

  it("begins with the rate of a change from before the first day, whatever stays later", () => {
    // 200,000 over 360 months at 7%: 1,330.60.
    const early = buildSchedule({ ...mortgage, keepPayment: true, rateChanges: [{ date: "2025-12-01", rate: 7 }] });
    expect(early.rows[0].payment).toBe(1330_60);
    expect(early.rows).toHaveLength(360);
  });

  it("has no answer after the last payment", () => {
    expect(rise(later, base, "2030-01-01", 1, false)).toBeNull();
  });
});

describe("refinancing", () => {
  const base = buildSchedule(falling);

  it("counts from when the switch has paid for itself", () => {
    // After six payments 600.00 are owed. The old loan would still cost 6 + 5 + 4 + 3 + 2 + 1 = 21.00.
    // Without interest from there on and with 10.00 of costs: −4.00 after one payment, +1.00 after two.
    const result = refinance(falling, base, { from: "2026-07-01", rate: 0, periods: 6, costs: 10_00, addCosts: false });
    expect(result).toMatchObject({ date: "2026-07-01", made: 6, owed: 600_00, saves: 11_00, pays: { count: 2, date: "2026-09-01" }, until: null, oldPayment: 106_00, newPayment: 100_00 });
  });

  it("counts costs that are borrowed as well", () => {
    // 610.00 without interest: the same 10.00, only paid later.
    const result = refinance(falling, base, { from: "2026-07-01", rate: 0, periods: 6, costs: 10_00, addCosts: true });
    expect(result).toMatchObject({ saves: 11_00, pays: { count: 2 }, newPayment: 101_67 });
  });

  it("says when costs are never made good", () => {
    const result = refinance(falling, base, { from: "2026-07-01", rate: 0, periods: 6, costs: 21_01, addCosts: false });
    expect(result).toMatchObject({ pays: null, saves: -1 });
  });

  it("notices a lower rate that costs more because it runs longer", () => {
    // 600.00 at half a percent a month over 24 months: 23 × 26.59 and a last 26.62 make 638.19, so 38.19 interest against 21.00 for the old loan.
    const result = refinance(falling, base, { from: "2026-07-01", rate: 6, periods: 24, costs: 0, addCosts: false });
    if (!result) throw new Error("no result");
    expect(result.newPayment).toBe(26_59);
    expect(result.next.totals.interest).toBe(38_19);
    expect(result.saves).toBe(21_00 - 38_19);
    expect(result.pays).toMatchObject({ count: 0 });
    expect(result.until?.count).toBeGreaterThan(6);
  });

  it("can start on the first day and has nothing to do after the last", () => {
    expect(refinance(falling, base, { from: "2025-01-01", rate: 6, periods: null, costs: 0, addCosts: false })).toMatchObject({ made: 0, owed: 1200_00, date: "2026-01-01" });
    expect(refinance(falling, base, { from: "2027-01-01", rate: 6, periods: 12, costs: 0, addCosts: false })).toBeNull();
    expect(refinance(falling, base, { from: "2029-01-01", rate: 6, periods: 12, costs: 0, addCosts: false })).toBeNull();
  });
});

describe("what counts", () => {
  it("moves one input at a time and sorts by the effect", () => {
    const effects = sensitivity(falling, buildSchedule(falling), { amount: 1200_00, upfrontFee: 0 }, 60);
    const of = (lever: string) => effects.find((effect) => effect.lever === lever);
    // The interest is 78.00 at 12%, so 84.50 at 13% and 71.50 at 11%.
    expect(of("rate")).toMatchObject({ step: 1, down: -6_50, up: 6_50 });
    // A tenth more borrowed is a tenth more interest.
    expect(of("amount")).toMatchObject({ down: -7_80, up: 7_80 });
    // Two years instead of one: 24 parts of 50.00, interest 12.00 + 11.50 + … + 0.50 = 150.00.
    expect(of("term")).toMatchObject({ step: 1, down: null, up: 72_00 });
    expect(of("fees")).toBeUndefined();
    const sizes = effects.map((effect) => Math.max(Math.abs(effect.down ?? 0), Math.abs(effect.up ?? 0)));
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
  });

  it("knows what fees cost, with the interest on borrowed ones", () => {
    const paid = { ...falling, feePerPeriod: 2_00 };
    expect(sensitivity(paid, buildSchedule(paid), { amount: 1200_00, upfrontFee: 50_00 }, 60).find((effect) => effect.lever === "fees")).toMatchObject({ down: -74_00 });
    // 120.00 on top of the loan cost 7.80 interest as well.
    const financed = { ...falling, principal: 1320_00 };
    expect(sensitivity(financed, buildSchedule(financed), { amount: 1200_00, upfrontFee: 120_00 }, 60).find((effect) => effect.lever === "fees")).toMatchObject({ down: -127_80 });
  });

  it("takes no more off the rate than there is", () => {
    const low = { ...mortgage, annualRate: 0.4 };
    expect(sensitivity(low, buildSchedule(low), { amount: 200_000_00, upfrontFee: 0 }, 60).find((effect) => effect.lever === "rate")?.down).toBeNull();
  });
});
