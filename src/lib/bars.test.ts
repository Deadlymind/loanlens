import { describe, expect, it } from "vitest";
import { layers, paidIn, pathSoFar, type Split, splitOf, splitYears } from "./bars";
import { defaultScenario, resolve } from "./loan/scenario";

const one = (label: string, index: number, interest: number, repaid: number, extra = 0): Split => ({ label, index, interest, repaid, extra });

describe("bars of a loan", () => {
  it("adds up the payments of each year", () => {
    const loan = resolve({ ...defaultScenario("", "2027-10-01"), extraPeriod: 200 }, 2);
    if (!loan.ok) throw new Error(loan.error);
    const { rows, totals } = loan.schedule;
    const years = splitYears(rows);
    // The first payment is due on 1 November: two in 2027, then twelve a year.
    expect(years.slice(0, 3).map(({ label, index }) => [label, index])).toEqual([["2027", 0], ["2028", 2], ["2029", 14]]);
    expect(years[0].interest).toBe(rows[0].interest + rows[1].interest);
    expect(years.reduce((sum, year) => sum + year.interest, 0)).toBe(totals.interest);
    expect(years.reduce((sum, year) => sum + year.repaid + year.extra, 0)).toBe(200000_00);
    expect(paidIn(splitOf(rows[0], 0))).toBe(1399_10);
  });

  it("stacks extra payments, what is repaid, and interest", () => {
    const columns = [one("a", 0, 60, 30, 10), one("b", 1, 20, 30)];
    // Two columns, each 500 wide, with a tenth of it free on either side. The highest one fills the box.
    expect(layers(columns, 100, 0.2)).toEqual({
      extra: "M50 100V90H450V100Z",
      repaid: "M50 90V60H450V90ZM550 100V70H950V100Z",
      interest: "M50 60V0H450V60ZM550 70V50H950V70Z",
    });
    // Without a gap each layer is one outline: along the top and back along the bottom.
    expect(layers(columns, 100).interest).toBe("M0 0H500V50H1000V70H500V60H0Z");
  });

  it("draws nothing for a loan without interest", () => {
    expect(pathSoFar([one("a", 0, 0, 100)])).toBe("");
    expect(pathSoFar([one("a", 0, 75, 100), one("b", 1, 25, 100)])).toBe("M0 100L500 25L1000 0V100Z");
    expect(layers([one("a", 0, 0, 0)], 0, 0.2)).toEqual({ extra: "", repaid: "", interest: "" });
  });
});
