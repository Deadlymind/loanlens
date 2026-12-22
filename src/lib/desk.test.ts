import { describe, expect, it } from "vitest";
import { copyLoan, deleteSaved, editLoan, isSample, linkTo, openSaved, readLink, readOldDesk, removeLoan, sampleDesk, sanitizeDesk, saveLoan, withoutLink } from "./desk";
import { resolve } from "./loan/scenario";

/** Exactly what the version before this one wrote into localStorage, taken from its own code. */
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

describe("what the old version stored", () => {
  it("opens with every loan, every value and the saved ones", () => {
    const desk = readOldDesk(reading(old));
    if (!desk) throw new Error("nothing opened");
    expect(desk).toMatchObject({ active: 1, currency: "EUR", format: "de-DE" });
    expect(desk.loans).toHaveLength(2);
    // An untouched "Scenario A" is named by its letter now, and names people gave stay.
    expect(desk.loans[0]).toMatchObject({ name: "", slot: 0, amount: 312500, rate: 4.35, termYears: 27, termMonths: 6, startDate: "2024-05-31", compounding: "semiannual", upfrontFee: 1500, financeFee: true, periodFee: 2.5, taxYear: 1800, insuranceYear: 640, extraPeriod: 150, extraAnnual: 1000, extraAnnualMonth: 6, extraFrom: "", onRateChange: "payment" });
    expect(desk.loans[0].lumps.map(({ date, amount }) => [date, amount])).toEqual([["2028-03-01", 7500]]);
    expect(desk.loans[0].rateChanges.map(({ date, rate }) => [date, rate])).toEqual([["2029-05-31", 5.1]]);
    expect(desk.loans[1]).toMatchObject({ name: "Grandma's offer", solve: "term", amountMode: "price", price: 400000, downMode: "amount", down: 90000, frequency: "biweekly", targetPayment: 900 });
    expect(desk.saved).toHaveLength(1);
    expect(desk.saved[0]).toMatchObject({ id: "s1", name: "Boat", savedAt: "2026-11-02T10:15:00.000Z", currency: "GBP" });
    expect(desk.saved[0].scenario).toMatchObject({ amount: 18000, rate: 7.9, termYears: 4 });
    for (const loan of desk.loans) expect(resolve(loan, 2).ok).toBe(true);
  });

  it("keeps the choice of the browser's number format", () => {
    const session = { ...(old["loanlens:session:v1"] as object), locale: "auto" };
    expect(readOldDesk(reading({ ...old, "loanlens:session:v1": session }))?.format).toBe("auto");
    expect(readOldDesk(reading({ ...old, "loanlens:session:v1": session, "loanlens:match-browser-format": true }))?.format).toBe("browser");
  });

  it("brings saved loans along even without a session, and finds nothing where there is nothing", () => {
    const desk = readOldDesk(reading({ "loanlens:saved:v1": old["loanlens:saved:v1"] }));
    expect(desk?.saved).toHaveLength(1);
    expect(desk && isSample(desk)).toBe(true);
    expect(readOldDesk(() => null)).toBeNull();
    expect(readOldDesk(() => "{broken")).toBeNull();
    expect(readOldDesk(reading({ "loanlens:session:v1": { scenarios: [] }, "loanlens:saved:v1": [] }))).toBeNull();
  });

  it("opens links of the old version", () => {
    // Written by the old version for a loan called "Fixed", 260,000 at 5.25% over 25 years, in euros.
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
    expect(address.split("#")[0]).toBe("https://example.test/calculator/");
    const link = readLink(address);
    if (typeof link === "string") throw new Error(link);
    expect(link.currency).toBe("SEK");
    expect(link.loans.map((loan) => [loan.name, loan.slot, loan.amount, loan.extraPeriod])).toEqual([["Дім 🏡", 0, 99999.5, 200], ["", 0, 99999.5, 200]]);
    expect(withoutLink(address)).toBe("/calculator/");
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

    const opened = openSaved({ ...sampleDesk(), saved: second.saved }, second.saved[0].id);
    expect(opened.loans.map((loan) => loan.name)).toEqual(["House"]);
    const beside = openSaved(editLoan({ ...sampleDesk(), saved: second.saved }, { name: "Mine" }), second.saved[0].id);
    expect(beside.loans.map((loan) => loan.name)).toEqual(["Mine", "House"]);
    expect(beside.active).toBe(1);
    expect(deleteSaved(second, second.saved[0].id).saved).toHaveLength(0);
  });

  it("repairs a damaged desk and refuses an empty one", () => {
    expect(sanitizeDesk(null)).toBeNull();
    expect(sanitizeDesk({ loans: [] })).toBeNull();
    const desk = sanitizeDesk({ loans: [{ id: "a", amount: "x", rate: -4 }], active: 9, currency: "???", format: "xx", saved: "no" });
    expect(desk).toMatchObject({ active: 0, currency: "NONE", format: "auto", saved: [] });
    expect(desk?.loans[0]).toMatchObject({ id: "a", amount: 200000, rate: 0 });
  });
});
