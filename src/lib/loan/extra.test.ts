import { describe, expect, it } from "vitest";
import { finishOf } from "../finish";
import { extraToFinishBy, whatPays } from "./aim";
import { changedExtra, newExtra, nextPayment, specWith } from "./extra";
import { factsOf } from "./facts";
import { decodeShare, defaultScenario, encodeShare, resolve, sanitizeScenario, type Resolved, type Scenario } from "./scenario";

/*
  A car loan that is being paid back: 18,500 at 7.9 % over 6 years, the first payment on 15 May 2025. On 23 December
  2026 twenty payments are made, and the next one is due on 15 January 2027. Every figure here was worked out by
  another program, in whole cents and with one loop over the payments.
*/
const car: Scenario = { ...defaultScenario("", "2025-04-15"), amount: 18_500, rate: 7.9, termYears: 6, termMonths: 0 };
const today = "2026-12-23";
const next = "2027-01-15";
const ok = (change: Partial<Scenario> = {}): Resolved => {
  const found = resolve({ ...car, ...change }, 2);
  if (!found.ok) throw new Error(found.error);
  return found;
};
/** The loan after "Pay this extra" for the day somebody wants to be free of it. */
const freeBy = (start: Resolved, day: string) => {
  const aim = extraToFinishBy(specWith(start, newExtra(start.scenario, 0, next)), day);
  if (!aim.ok) throw new Error("out of reach");
  return { extra: aim.extra, loan: ok({ ...start.scenario, ...newExtra(start.scenario, aim.extra / 100, next) }) };
};

describe("the next payment", () => {
  const { rows } = ok().base;
  it("is the first one that is still to come", () => {
    expect(nextPayment(rows, today)).toBe(next);
    expect(nextPayment(rows, next)).toBe(next);
    expect(nextPayment(rows, "2027-01-16")).toBe("2027-02-15");
  });
  it("is none before the first payment, after the last one, and while today is not known", () => {
    expect(nextPayment(rows, "2025-05-15")).toBe("");
    expect(nextPayment(rows, "2025-05-16")).toBe("2025-06-15");
    expect(nextPayment(rows, "2031-04-15")).toBe("2031-04-15");
    expect(nextPayment(rows, "2031-04-16")).toBe("");
    expect(nextPayment(rows, "")).toBe("");
  });
});

describe("another extra on a running loan", () => {
  it("counts from the next payment, not from payments that were made long ago", () => {
    const { extra, loan } = freeBy(ok(), "2029-04-15");
    // Counted from the first payment it would be 127.32, which nobody can go back and pay.
    expect(extra).toBe(233_69);
    expect(loan.summary).toMatchObject({ periods: 48, payoffDate: "2029-04-15", saved: { interest: 1220_11 } });
    expect(loan.schedule.rows[47].payment + loan.schedule.rows[47].extra).toBe(556_96);
    // The same last payment on paper and in the workbook, with the extra that goes with it.
    expect(factsOf(loan).find((fact) => fact.label === "Last payment")?.minor).toBe(556_96);
    expect(loan.schedule.rows[19].extra).toBe(0);
    expect(loan.schedule.rows[20].extra).toBe(233_69);
    // One cent less is one payment more.
    expect(ok(newExtra(car, 233.68, next)).summary.periods).toBe(49);
  });

  it("leaves what was paid extra before in the loan", () => {
    const start = ok({ extraPeriod: 50 });
    const { extra, loan } = freeBy(start, "2029-04-15");
    expect(extra).toBe(191_91);
    expect(loan.summary.periods).toBe(48);
    expect(loan.summary.saved?.interest).toBe(1389_85);
    expect(loan.schedule.totals.extra).toBe(6373_39);
    expect(loan.scenario).toMatchObject({ extraPeriod: 191.91, extraFrom: next, extraEarlier: [{ date: "2025-04-15", amount: 50 }] });
  });

  it("keeps every earlier step", () => {
    const start = ok({ extraPeriod: 80, extraFrom: "2026-01-01", extraEarlier: [{ id: "a", date: "2025-04-15", amount: 50 }] });
    expect(start.schedule.rows.slice(7, 9).map((row) => row.extra)).toEqual([50_00, 80_00]);
    const { extra, loan } = freeBy(start, "2029-04-15");
    expect(extra).toBe(177_27);
    expect(loan.summary.saved?.interest).toBe(1439_84);
    expect(loan.scenario.extraEarlier.map(({ date, amount }) => [date, amount])).toEqual([
      ["2025-04-15", 50],
      ["2026-01-01", 80],
    ]);
  });

  it("keeps the yearly extra of the years before", () => {
    const start = ok({ extraAnnual: 1000, extraAnnualMonth: 12 });
    const { extra, loan } = freeBy(start, "2029-04-15");
    expect(extra).toBe(82_27);
    expect(loan.summary.saved?.interest).toBe(1459_98);
    expect(loan.schedule.rows[7]).toMatchObject({ date: "2025-12-15", extra: 1000_00 });
  });

  it("can also be less than before, or none", () => {
    const start = ok({ extraPeriod: 50 });
    const none = ok(newExtra(start.scenario, 0, next));
    expect([none.summary.periods, none.summary.finalPayment, none.summary.saved?.interest]).toEqual([68, 137_13, 480_37]);
    expect(ok(newExtra(start.scenario, 100, next)).summary.saved?.interest).toBe(1074_32);
  });

  it("says what a payment is good for from the next one on", () => {
    const start = ok();
    const can = whatPays(specWith(start, newExtra(car, 0, next)), 1199_10, start.summary.payment, 720);
    expect(can.extra).toBe(875_64);
    expect(can.schedule?.rows).toHaveLength(33);
    expect(start.summary.totalInterest - (can.schedule?.totals.interest ?? 0)).toBe(1982_03);
  });

  it("keeps the day of an extra that is still to begin, and counts from the first payment of a new loan", () => {
    expect(newExtra({ ...car, extraPeriod: 10, extraFrom: "2028-01-01" }, 20, next)).toEqual({ extraPeriod: 20 });
    expect(newExtra(car, 20, "")).toEqual({ extraPeriod: 20 });
  });
});

describe("the extra of the loan, changed by hand", () => {
  it("begins with the next payment when it is the first one", () => {
    expect(changedExtra(car, 100, next)).toEqual({ extraPeriod: 100, extraFrom: next, extraEarlier: [] });
    expect(changedExtra(car, 100, "")).toEqual({ extraPeriod: 100 });
  });

  it("keeps its day while a new amount is typed", () => {
    const since: Scenario = { ...car, extraPeriod: 50 };
    expect(changedExtra(since, 150, next)).toEqual({ extraPeriod: 150 });
    // The field is emptied for a moment. The extra still counts from the first payment afterwards.
    const empty = { ...since, ...changedExtra(since, 0, next) };
    const typed = { ...empty, ...changedExtra(empty, 150, next) };
    expect(ok(typed).summary).toEqual(ok({ extraPeriod: 150 }).summary);
  });

  it("is what the flag at the end changes", () => {
    const moved = (loan: Resolved) => {
      let patch: Partial<Scenario> = {};
      finishOf(loan, next, (extra) => (patch = extra)).onPick("2029-04-15");
      return patch;
    };
    expect(moved(ok())).toEqual({ extraPeriod: 233.69, extraFrom: next, extraEarlier: [] });
    // This one has counted from the first payment so far, and goes on to.
    expect(moved(ok({ extraPeriod: 50 }))).toEqual({ extraPeriod: 127.32 });
  });
});

describe("earlier extras in links and saved loans", () => {
  const loan: Scenario = { ...car, extraPeriod: 80, extraFrom: next, extraEarlier: [{ id: "a", date: "2025-04-15", amount: 50 }] };
  it("travel with the loan", () => {
    const [found] = decodeShare(encodeShare({ scenarios: [loan], currency: "EUR", locale: "auto" }))?.scenarios ?? [];
    expect(resolve(found, 2)).toMatchObject({ summary: ok(loan).summary });
    expect(found.extraEarlier).toMatchObject([{ date: "2025-04-15", amount: 50 }]);
  });
  it("are read with care", () => {
    const found = sanitizeScenario({ ...loan, extraEarlier: [{ date: "soon", amount: 1 }, null, { date: "2025-05-15", amount: -5 }, { date: "2025-06-15", amount: "7" }] });
    expect(found.extraEarlier.map(({ date, amount }) => [date, amount])).toEqual([
      ["2025-05-15", 0],
      ["2025-06-15", 0],
    ]);
    expect(sanitizeScenario({ ...car, extraEarlier: undefined }).extraEarlier).toEqual([]);
  });
  it("do not count without a day on which the present extra begins", () => {
    expect(ok({ ...loan, extraFrom: "" }).summary).toEqual(ok({ extraPeriod: 80 }).summary);
  });
});
