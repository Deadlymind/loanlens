import { describe, expect, it } from "vitest";
import { finishOf } from "./finish";
import { defaultScenario, resolve, type Scenario } from "./loan/scenario";

const loan = (change: Partial<Scenario> = {}) => {
  const found = resolve({ ...defaultScenario("", "2027-01-01"), ...change }, 2);
  if (!found.ok) throw new Error(found.error);
  return found;
};
/** Moves the flag and gives back the loan with the extra payment that this asks for. */
const moved = (start: ReturnType<typeof loan>, move: (flag: ReturnType<typeof finishOf>) => void) => {
  let extra = -1;
  move(finishOf(start, "", ({ extraPeriod = -1 }) => (extra = extraPeriod)));
  return { extra, end: extra < 0 ? null : loan({ ...start.scenario, extraPeriod: extra }).summary.payoffDate };
};

describe("the flag at the end", () => {
  it("finds the extra payment for the day it is moved to", () => {
    const { extra, end } = moved(loan(), (flag) => flag.onPick("2047-01-20"));
    // 200,000 at 6 % is repaid in 20 years with 1,432.86 a month, which is 233.76 more than 1,199.10.
    expect(extra).toBe(233.77);
    expect(end).toBe("2047-01-01");
  });

  it("goes one payment earlier and later", () => {
    const start = loan({ extraPeriod: 200 });
    const flag = finishOf(start, "", () => undefined);
    expect([flag.count, flag.most]).toEqual([252, 360]);
    expect(moved(start, (one) => one.onStep(-1)).end).toBe("2047-12-01");
    expect(moved(start, (one) => one.onStep(1)).end).toBe("2048-02-01");
  });

  it("takes the extra away at the regular end and stops at the ends", () => {
    const start = loan({ extraPeriod: 200 });
    expect(moved(start, (flag) => flag.onPick("2060-01-01")).extra).toBe(0);
    expect(moved(loan(), (flag) => flag.onStep(5)).extra).toBe(-1);
    // The first payment cannot come sooner: everything at once.
    expect(moved(start, (flag) => flag.onPick("2020-01-01")).end).toBe("2027-02-01");
  });
});
