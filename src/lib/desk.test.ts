import { describe, expect, it } from "vitest";
import { classicOpen, classicSaved, copyLoan, type Desk, deleteSaved, editLoan, freeName, isSample, linkTo, openLink, openSaved, putOn, readLink, removeLoan, sampleDesk, sampleLoan, sanitizeDesk, saveLoan, takeOver, textOfOpen, textOfSaved, wayTo, withoutLink } from "./desk";
import { defaultScenario, resolve, type Scenario } from "./loan/scenario";

/** Exactly what the classic design writes into localStorage, taken from its own code. */
const old: Record<string, unknown> = {
  "loanlens:session:v1": {
    scenarios: [
      { id: "m1abc", name: "Scenario A", solve: "payment", amountMode: "loan", amount: 312500, price: 250000, downMode: "percent", down: 20, rate: 4.35, termYears: 27, termMonths: 6, startDate: "2024-05-31", frequency: "monthly", compounding: "semiannual", type: "standard", ioYears: 5, ioMonths: 0, targetPayment: 1200, upfrontFee: 1500, financeFee: true, periodFee: 2.5, taxYear: 1800, insuranceYear: 640, otherMonth: 0, extraPeriod: 150, extraAnnual: 1000, extraAnnualMonth: 6, lumps: [{ id: "l1", date: "2028-03-01", amount: 7500 }], rateChanges: [{ id: "r1", date: "2029-05-31", rate: 5.1 }] },
      { id: "m1abd", name: "Grandma's offer", solve: "term", amountMode: "price", amount: 200000, price: 400000, downMode: "amount", down: 90000, rate: 3, termYears: 30, termMonths: 0, startDate: "2025-01-01", frequency: "biweekly", compounding: "same", type: "standard", ioYears: 5, ioMonths: 0, targetPayment: 900, upfrontFee: 0, financeFee: false, periodFee: 0, taxYear: 0, insuranceYear: 0, otherMonth: 0, extraPeriod: 0, extraAnnual: 0, extraAnnualMonth: 1, lumps: [], rateChanges: [] },
    ],
    active: 1,
    currency: "EUR",
    locale: "de-DE",
  },
  "loanlens:automatic-names:v1": ["Scenario A", null],
  "loanlens:saved:v1": [{ id: "s1", name: "Boat", savedAt: "2026-11-02T10:15:00.000Z", currency: "GBP", scenario: { name: "Boat", amount: 18000, rate: 7.9, termYears: 4, startDate: "2026-12-01" } }],
  "loanlens:match-browser-format": false,
};
const reading = (stored: Record<string, unknown>) => (key: string) => (key in stored ? JSON.stringify(stored[key]) : null);

describe("what the classic design keeps", () => {
  it("opens with every loan, every value and the saved ones", () => {
    const open = classicOpen(reading(old));
    if (!open) throw new Error("nothing opened");
    const desk = takeOver(putOn(sampleDesk(), open), classicSaved(reading(old)));
    expect(desk).toMatchObject({ active: 1, currency: "EUR", format: "de-DE" });
    expect(desk.loans).toHaveLength(2);
    // An untouched "Scenario A" is named by its letter now, and names people gave stay.
    expect(desk.loans[0]).toMatchObject({ name: "", slot: 0, amount: 312500, rate: 4.35, termYears: 27, termMonths: 6, startDate: "2024-05-31", compounding: "semiannual", upfrontFee: 1500, financeFee: true, periodFee: 2.5, taxYear: 1800, insuranceYear: 640, extraPeriod: 150, extraAnnual: 1000, extraAnnualMonth: 6, extraFrom: "", onRateChange: "payment" });
    expect(desk.loans[0].lumps.map(({ date, amount }) => [date, amount])).toEqual([["2028-03-01", 7500]]);
    expect(desk.loans[0].rateChanges.map(({ date, rate }) => [date, rate])).toEqual([["2029-05-31", 5.1]]);
    expect(desk.loans[1]).toMatchObject({ name: "Grandma's offer", solve: "term", amountMode: "price", price: 400000, downMode: "amount", down: 90000, frequency: "biweekly", targetPayment: 900 });
    expect(desk.saved).toHaveLength(1);
    expect(desk.saved[0]).toMatchObject({ name: "Boat", savedAt: "2026-11-02T10:15:00.000Z", currency: "GBP" });
    expect(desk.saved[0].scenario).toMatchObject({ amount: 18000, rate: 7.9, termYears: 4 });
    for (const loan of desk.loans) expect(resolve(loan, 2).ok).toBe(true);
  });

  it("keeps the choice of the browser's number format", () => {
    const session = { ...(old["loanlens:session:v1"] as object), locale: "auto" };
    expect(classicOpen(reading({ ...old, "loanlens:session:v1": session }))?.format).toBe("auto");
    expect(classicOpen(reading({ ...old, "loanlens:session:v1": session, "loanlens:match-browser-format": true }))?.format).toBe("browser");
  });

  it("finds nothing where there is nothing", () => {
    for (const read of [() => null, () => "{broken", reading({ "loanlens:session:v1": { scenarios: [] }, "loanlens:saved:v1": {} })]) {
      expect(classicOpen(read)).toBeNull();
      expect(classicSaved(read)).toEqual([]);
    }
  });

  it("does not take the example it begins with for somebody's work", () => {
    // Written on every first visit, with the day of that visit as the start.
    const visit = (change: Partial<Scenario> = {}, currency = "USD", names: (string | null)[] = ["Scenario A"]) => {
      const { slot: _slot, extraFrom: _from, onRateChange: _how, ...first } = { ...defaultScenario("Scenario A", "2026-12-22"), ...change };
      return classicOpen(reading({ "loanlens:session:v1": { scenarios: [first], active: 0, currency, locale: "auto" }, "loanlens:automatic-names:v1": names }));
    };
    expect(visit()).toBeNull();
    expect(visit({ amount: 210000 })?.loans[0].amount).toBe(210000);
    expect(visit({ name: "Barn" }, "USD", [null])?.loans[0].name).toBe("Barn");
    expect(visit({}, "EUR")?.currency).toBe("EUR");
  });

  it("is news only when somebody has changed it", () => {
    const text = (stored: Record<string, unknown>) => textOfOpen(classicOpen(reading(stored)) as NonNullable<ReturnType<typeof classicOpen>>);
    const session = old["loanlens:session:v1"] as { scenarios: Record<string, unknown>[]; active: number };
    // The classic design gives its loans new marks on every visit and may write them in another order.
    const again = { ...session, active: 0, scenarios: session.scenarios.map((loan) => ({ ...Object.fromEntries(Object.entries(loan).reverse()), id: `new ${loan.id}` })) };
    expect(text({ ...old, "loanlens:session:v1": again })).toBe(text(old));
    expect(text({ ...old, "loanlens:session:v1": { ...session, scenarios: [{ ...session.scenarios[0], rate: 4.36 }, session.scenarios[1]] } })).not.toBe(text(old));
    // On the desk it is still known as the same, also after a visit to the store.
    const desk = putOn(sampleDesk(), classicOpen(reading(old)) as NonNullable<ReturnType<typeof classicOpen>>);
    expect(textOfOpen(sanitizeDesk(JSON.parse(JSON.stringify(desk))) as Desk)).toBe(text(old));
    const [first] = classicSaved(reading(old));
    const [second] = classicSaved(reading(old));
    expect(first.scenario.id).not.toBe(second.scenario.id);
    expect(textOfSaved(first)).toBe(textOfSaved(second));
  });

  it("joins the saved loans here without replacing one", () => {
    const [boat] = classicSaved(reading(old));
    const mine = saveLoan(editLoan(sampleDesk(), { amount: 5000 }), "Boat", "2026-12-01T00:00:00.000Z");
    const both = takeOver(mine, [boat]);
    // The newest first. The one that was here keeps its name.
    expect(both.saved.map((item) => [item.name, item.scenario.amount])).toEqual([["Boat", 5000], ["Boat (2)", 18000]]);
    expect(takeOver(takeOver(sampleDesk(), [boat]), [boat]).saved).toHaveLength(1);
    expect(takeOver(both, [{ ...boat, savedAt: "2026-12-24T00:00:00.000Z", scenario: { ...boat.scenario, rate: 8 } }]).saved.map((item) => item.name)).toEqual(["Boat (3)", "Boat", "Boat (2)"]);
    expect(isSample(takeOver(sampleDesk(), [boat]))).toBe(true);
    expect(mine.saved).toHaveLength(1);
  });

  it("makes links that open here too", () => {
    // Written by the classic design for a loan called "Fixed", 260,000 at 5.25% over 25 years, in euros.
    const packed = "eyJ2IjoxLCJjIjoiRVVSIiwibCI6ImZyLUZSIiwicyI6W3sibmFtZSI6IkZpeGVkIiwiYW1vdW50IjoyNjAwMDAsInJhdGUiOjUuMjUsInRlcm1ZZWFycyI6MjUsInN0YXJ0RGF0ZSI6IjIwMjctMDEtMDEifV19";
    const link = readLink(`https://loanlens.deadlymind.com/calculator/?s=${packed}&lang=fr`);
    if (typeof link === "string") throw new Error(link);
    expect(link).toMatchObject({ currency: "EUR", format: "fr-FR" });
    expect(link.loans[0]).toMatchObject({ name: "Fixed", amount: 260000, rate: 5.25, termYears: 25, startDate: "2027-01-01", frequency: "monthly", extraPeriod: 0 });
    expect(withoutLink(`https://loanlens.deadlymind.com/calculator/?s=${packed}&labels=0&lang=fr`)).toBe("/calculator/?lang=fr");
  });
});

describe("links", () => {
  it("keep the loans behind the #, where no server sees them", () => {
    const desk = copyLoan(editLoan(sampleDesk(), { name: "Дім 🏡", amount: 99999.5 }));
    const address = linkTo("https://example.test", { ...desk, currency: "SEK" });
    // The classic design cannot read it, so it asks for this one.
    expect(address.split("#")[0]).toBe("https://example.test/calculator/?look=new");
    expect(wayTo({ ...desk, currency: "SEK" })).toBe(`/calculator/#${address.split("#")[1]}`);
    const link = readLink(address);
    if (typeof link === "string") throw new Error(link);
    expect(link.currency).toBe("SEK");
    expect(link.loans.map((loan) => [loan.name, loan.slot, loan.amount, loan.extraPeriod])).toEqual([["Дім 🏡", 0, 99999.5, 200], ["", 0, 99999.5, 200]]);
    // By the time the page looks at it, the design has been settled and taken out.
    expect(withoutLink(address.replace("?look=new", ""))).toBe("/calculator/");
  });

  it("tell a broken link from none", () => {
    expect(readLink("https://example.test/calculator/")).toBe("none");
    expect(readLink("https://example.test/calculator/#schedule")).toBe("none");
    expect(readLink("https://example.test/calculator/#s=%%%")).toBe("broken");
    expect(readLink("https://example.test/calculator/?s=hello")).toBe("broken");
  });
});

describe("loans on the desk", () => {
  it("copies, removes and keeps letters apart", () => {
    const one = editLoan(sampleDesk(), { name: "" });
    const three = copyLoan(copyLoan(one));
    expect(three.loans.map((loan) => loan.slot)).toEqual([0, 1, 2]);
    expect(three.active).toBe(2);
    const two = removeLoan(three, 1);
    expect(two.loans.map((loan) => loan.slot)).toEqual([0, 2]);
    expect(two.active).toBe(1);
    // The letter that became free is the next to be used, and four is the most.
    const four = copyLoan(copyLoan(two));
    expect(four.loans.map((loan) => loan.slot)).toEqual([0, 2, 1, 3]);
    expect(copyLoan(four)).toBe(four);
    expect(removeLoan(one, 0)).toBe(one);
    expect(new Set(four.loans.map((loan) => loan.id)).size).toBe(4);
  });

  it("saves under a name, replaces the same name, opens and deletes", () => {
    const now = "2027-02-03T04:05:06.000Z";
    const first = saveLoan(editLoan(sampleDesk(), { amount: 1000 }), "  House ", now);
    expect(first.saved.map((item) => [item.name, item.scenario.amount])).toEqual([["House", 1000]]);
    expect(first.loans[0].name).toBe("House");
    const second = saveLoan(editLoan(first, { amount: 2000 }), "House", now);
    expect(second.saved.map((item) => item.scenario.amount)).toEqual([2000]);

    const mine = editLoan({ ...sampleDesk(), saved: second.saved }, { name: "Mine" });
    // The untouched example makes room, a loan of one's own does so only when that is asked for.
    expect(openSaved({ ...sampleDesk(), saved: second.saved }, second.saved[0].id, true).loans.map((loan) => loan.name)).toEqual(["House"]);
    expect(openSaved(mine, second.saved[0].id, false).loans.map((loan) => loan.name)).toEqual(["House"]);
    const beside = openSaved(mine, second.saved[0].id, true);
    expect(beside.loans.map((loan) => loan.name)).toEqual(["Mine", "House"]);
    expect(beside.active).toBe(1);
    expect(deleteSaved(second, second.saved[0].id).saved).toHaveLength(0);
  });

  it("finds a name that no saved loan has", () => {
    const now = "2027-02-03T04:05:06.000Z";
    const one = saveLoan(sampleDesk(), "Loan A", now);
    expect(freeName("Loan B", one.saved)).toBe("Loan B");
    expect(freeName("Loan A", one.saved)).toBe("Loan A (2)");
    expect(freeName("Loan A", saveLoan(one, "Loan A (2)", now).saved)).toBe("Loan A (3)");
  });

  it("takes an example with other figures for somebody's work", () => {
    expect(isSample(sampleDesk())).toBe(true);
    expect(isSample(editLoan(sampleDesk(), { amount: 180000 }))).toBe(false);
    expect(isSample(editLoan(sampleDesk(), { name: "Mine" }))).toBe(false);
  });

  it("opens a link without losing a loan", () => {
    const called = (loan: Scenario) => loan.name || `Loan ${"ABCD"[loan.slot]}`;
    const open = (desk: Desk, loans: Scenario[], currency = "NONE", untouched = false) => openLink(desk, { loans, currency, format: "auto" }, untouched, "2027-03-04T05:06:07.000Z", called);
    const guest = { ...sampleLoan(), id: "guest", name: "", amount: 90000 };
    const mine = editLoan(sampleDesk(), { name: "", amount: 150000 });

    expect(open(sampleDesk(), [guest], "EUR")).toMatchObject({ how: "alone", desk: { currency: "EUR", active: 0, loans: [{ amount: 90000 }] } });
    // There is room: it goes beside, under a letter of its own.
    const beside = open(mine, [guest]);
    expect(beside).toMatchObject({ how: "beside", desk: { active: 1, loans: [{ amount: 150000, slot: 0 }, { amount: 90000, slot: 1 }] } });
    // The same link again finds the loan already there.
    expect(open(beside.desk, [guest])).toMatchObject({ how: "there", desk: { active: 1 } });
    expect(open(beside.desk, [guest]).desk.loans).toHaveLength(2);
    // Another currency cannot stand on the same desk: the loans there are put aside, each once.
    const instead = open({ ...mine, currency: "USD" }, [guest], "EUR");
    expect(instead).toMatchObject({ how: "instead", desk: { currency: "EUR", loans: [{ amount: 90000 }], saved: [{ name: "Loan A", currency: "USD", savedAt: "2027-03-04T05:06:07.000Z", scenario: { amount: 150000 } }] } });
    // Four loans in a link leave no room beside one's own.
    const four = [1, 2, 3, 4].map((amount) => ({ ...guest, id: String(amount), amount }));
    const full = open(mine, four);
    expect(full.how).toBe("instead");
    expect(full.desk.loans.map((loan) => loan.amount)).toEqual([1, 2, 3, 4]);
    expect(full.desk.saved.map((item) => item.scenario.amount)).toEqual([150000]);
    expect(open({ ...full.desk, loans: mine.loans, currency: "USD" }, [guest], "EUR").desk.saved).toHaveLength(1);
  });

  it("keeps what somebody tried out, and only what makes sense", () => {
    const plans = { by: "2040-01-01", pay: 1500, riseFrom: "2030-02-30", riseKeeps: "payment", swapFrom: "2031-01-01", swapRate: 4.5, swapYears: 900, swapCosts: -5, swapAdds: true };
    expect(sanitizeDesk({ ...sampleDesk(), plans })?.plans).toEqual({ by: "2040-01-01", pay: 1500, riseFrom: "", riseKeeps: "payment", swapFrom: "2031-01-01", swapRate: 4.5, swapYears: null, swapCosts: 0, swapAdds: true });
    expect(sanitizeDesk({ ...sampleDesk(), plans: undefined })?.plans).toEqual(sampleDesk().plans);
  });

  it("repairs a damaged desk and refuses an empty one", () => {
    expect(sanitizeDesk(null)).toBeNull();
    expect(sanitizeDesk({ loans: [] })).toBeNull();
    const desk = sanitizeDesk({ loans: [{ id: "a", amount: "x", rate: -4 }], active: 9, currency: "???", format: "xx", saved: "no" });
    expect(desk).toMatchObject({ active: 0, currency: "NONE", format: "auto", saved: [] });
    expect(desk?.loans[0]).toMatchObject({ id: "a", amount: 200000, rate: 0 });
  });
});
