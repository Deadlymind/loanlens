import { describe, expect, it } from "vitest";
import { acrossOf, bodyPath, capPath, dayOf, edgePath, facetsOf, foldsOf, heightOf, indexOn, levelsOf, loanOf, marksOf, nearest, outline, profileOf, skyFor, wholeOf } from "./mountain";
import { defaultScenario, resolve, type Scenario } from "./scenario";

const loan = (over: Partial<Scenario> = {}) => {
  const out = resolve({ ...defaultScenario("x", "2027-01-01"), ...over }, 2);
  if (!out.ok) throw new Error(out.error);
  return out;
};
const profile = (over: Partial<Scenario> = {}) => {
  const { schedule, summary } = loan(over);
  return profileOf(schedule, summary.principal, "2027-01-01");
};

describe("the mountain", () => {
  it("is as high as everything still to be paid", () => {
    const whole = profile();
    expect(whole.top).toBe(200_000_00 + 231_677_04);
    expect(whole.days).toHaveLength(361);
    // After the first payment of 1,199.10, of which 1,000.00 is interest.
    expect([whole.balance[1], whole.interest[1]]).toEqual([199_800_90, 230_677_04]);
    expect(wholeOf(whole, 0) - wholeOf(whole, 1)).toBe(1199_10);
    expect([whole.balance[360], whole.interest[360]]).toEqual([0, 0]);
    expect([whole.start, whole.end]).toEqual(["2027-01-01", "2057-01-01"]);
  });

  it("draws from the summit on the left to the ground on the right", () => {
    const whole = profile();
    const frame = { from: whole.days[0], to: whole.days[360], top: whole.top };
    expect(edgePath(whole, frame, wholeOf).startsWith("M0 0L")).toBe(true);
    expect(edgePath(whole, frame, wholeOf).endsWith("L1000 1000")).toBe(true);
    expect(bodyPath(whole, frame, loanOf).endsWith("L1000 1000L0 1000Z")).toBe(true);
    // The interest covers 231,677.04 of 431,677.04: its lower edge starts 53.67 percent down.
    expect(capPath(whole, frame).endsWith("L0 536.7Z")).toBe(true);
    expect([acrossOf(whole.days[0], frame), heightOf(whole.top, frame), heightOf(0, frame)]).toEqual([0, 0, 1000]);
    expect(facetsOf(whole, foldsOf(whole, "monthly"), frame, wholeOf, loanOf).lit).not.toContain("NaN");
  });

  it("folds the rock by years, and by less where a loan is short", () => {
    const years = foldsOf(profile(), "monthly");
    expect([years.months, years.dates.length, years.dates[1], years.dates[30]]).toEqual([12, 31, "2028-01-01", "2057-01-01"]);
    expect(foldsOf(profile({ termYears: 10 }), "monthly").months).toBe(3);
    expect(foldsOf(profile({ termYears: 2 }), "monthly").months).toBe(1);
    expect(foldsOf(profile({ termYears: 60 }), "monthly").months).toBe(24);
    // Three payments: each of them is a fold.
    expect(foldsOf(profile({ termYears: 0, termMonths: 3 }), "monthly")).toMatchObject({ months: 0, dates: ["2027-01-01", "2027-02-01", "2027-03-01", "2027-04-01"] });
  });

  it("keeps both edges of a lump sum in a long loan", () => {
    const long = profile({ termYears: 40, lumps: [{ id: "l", date: "2040-06-01", amount: 50000 }] });
    const index = long.dates.indexOf("2040-06-01");
    const chosen = outline(long);
    expect(chosen.length).toBeLessThan(200);
    expect([chosen.includes(index - 1), chosen.includes(index), chosen[0], chosen[chosen.length - 1]]).toEqual([true, true, 0, long.days.length - 1]);
  });

  it("finds the payment a pointer means", () => {
    const whole = profile();
    expect(indexOn(whole, dayOf("2027-02-28"))).toBe(1);
    expect(nearest(whole, dayOf("2027-02-28"))).toBe(2);
    expect(nearest(whole, dayOf("1999-01-01"))).toBe(0);
    expect(nearest(whole, dayOf("2100-01-01"))).toBe(360);
  });

  it("comes down far enough for somebody to pass below words in the sky", () => {
    // Without interest the way goes straight down: half way along it is half as high.
    const whole = profile({ rate: 0, termYears: 10 });
    const frame = { from: whole.days[0], to: whole.days[120], top: whole.top };
    const sky = (words: number, share = 0.5) => skyFor(whole, frame, { share, words, tall: 50, ground: 300 });
    // With the summit at 120 px the way is at 120 + 180 ÷ 2 = 210 px there, 50 px below the words.
    expect(sky(160)).toBe(120);
    expect(sky(100)).toBe(0);
    // Words that begin before the loan does stand above the summit.
    expect(sky(80, -0.2)).toBe(130);
    // More than half of the height always stays, and nothing has to go where the loan is over.
    expect(sky(290)).toBe(165);
    expect(skyFor(whole, { ...frame, to: frame.to * 2 }, { share: 0.9, words: 280, tall: 50, ground: 300 })).toBe(0);
  });

  it("puts round amounts and years where there is room for them", () => {
    expect(levelsOf(431_677_04, 2)).toEqual([200_000_00, 400_000_00]);
    expect(levelsOf(431_677_04, 2, 5)).toEqual([100_000_00, 200_000_00, 300_000_00, 400_000_00]);
    expect(levelsOf(30_000_000, 0, 3)).toEqual([10_000_000, 20_000_000]);
    expect(levelsOf(0, 2)).toEqual([]);
    expect(marksOf("2027-01-01", "2057-01-01", 7).map((mark) => mark.date.slice(0, 4))).toEqual(["2030", "2035", "2040", "2045", "2050", "2055"]);
    expect(marksOf("2027-03-15", "2028-03-15", 6).map((mark) => mark.date)).toEqual(["2027-04-01", "2027-06-01", "2027-08-01", "2027-10-01", "2027-12-01", "2028-02-01"]);
  });
});
