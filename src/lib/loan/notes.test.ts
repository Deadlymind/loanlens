import { describe, expect, it } from "vitest";
import { each, laterPayments } from "../say";
import { factsOf } from "./facts";
import { CURRENCIES, describePeriods, makeFormatter, readNumber } from "./format";
import { defaultScenario, resolve, type Scenario } from "./scenario";

/** The number, or null for anything that is none yet. */
const parseNumber = (...read: Parameters<typeof readNumber>): number | null => {
  const found = readNumber(...read);
  return found === "unfinished" ? null : found;
};

const loan = (over: Partial<Scenario> = {}) => {
  const out = resolve({ ...defaultScenario("x", "2027-01-01"), ...over }, 2);
  if (!out.ok) throw new Error(out.error);
  return out;
};
const kinds = (over: Partial<Scenario>) => loan(over).notes.map((note) => note.kind);

describe("nothing is dropped or distorted without a word", () => {
  it("has nothing to say about an ordinary loan", () => {
    expect(kinds({})).toEqual([]);
    expect(kinds({ extraPeriod: 200 })).toEqual([]);
    expect(kinds({ type: "fixedPrincipal" })).toEqual([]);
    expect(kinds({ type: "interestOnly", ioYears: 29, ioMonths: 11 })).toEqual([]);
  });

  it("warns when rounding leaves most of the loan for the last payment", () => {
    // 200,000 at 100%: 16,666.67 a month is exactly the interest, so nothing is repaid until the end.
    const { notes, summary } = loan({ rate: 100 });
    expect(summary.payment).toBe(16_666_67);
    expect(notes).toContainEqual({ kind: "bigLast", payment: 216_666_67, usual: 16_666_67 });
  });

  it("warns when rounding up ends the loan early", () => {
    // 8,333.3368 becomes 8,333.34, and at 50% that third of a cent grows into years.
    const { notes, summary } = loan({ rate: 50 });
    expect(summary.payment).toBe(8333_34);
    // ln(8,333.34 ÷ 0.00667) ÷ ln(1 + 0.5 ÷ 12) = 343.9 payments
    expect(summary.periods).toBe(344);
    expect(notes).toEqual([{ kind: "endsEarly", count: 16 }]);
  });

  it("names dated entries outside the loan", () => {
    const lump = (date: string, amount = 100) => ({ lumps: [{ id: "a", date, amount }] });
    expect(kinds(lump("2026-05-01"))).toEqual(["lumpBeforeStart"]);
    expect(kinds(lump("2060-05-01"))).toEqual(["lumpsUnused"]);
    expect(kinds(lump("2027-05-01", 900000))).toEqual(["lumpsUnused"]);
    expect(kinds({ rateChanges: [{ id: "a", date: "2026-12-31", rate: 7 }] })).toEqual(["rateBeforeStart"]);
    expect(kinds({ rateChanges: [{ id: "a", date: "2056-12-01", rate: 7 }] })).toEqual([]);
    expect(kinds({ rateChanges: [{ id: "a", date: "2056-12-02", rate: 7 }] })).toEqual(["rateAfterEnd"]);
    expect(kinds({ extraPeriod: 100, extraFrom: "2058-01-01" })).toEqual(["extraAfterEnd"]);
  });
});

describe("what becomes of the payment", () => {
  const seven = { id: "a", date: "2030-01-01", rate: 7 };
  const later = (over: Partial<Scenario>) => laterPayments(loan(over), makeFormatter("NONE", "en-US", "en"));

  // The figures come from the second calculation, in whole cents and exact fractions.
  it("says from when on it is another one", () => {
    expect(later({ rateChanges: [seven] })).toBe("From February 2030 on the payment is 1,321.76.");
    expect(later({ type: "interestOnly", ioYears: 5, ioMonths: 0 })).toBe("From February 2032 on the payment is 1,288.60.");
    expect(later({ type: "fixedPrincipal", termYears: 10 })).toBe("The payment falls to 1,674.60 by the end.");
    expect(later({ type: "interestOnly", termYears: 1, ioYears: 0, ioMonths: 11 })).toBe("The last payment is 201,000.00.");
  });

  it("says between which amounts it lies when it changes more than once", () => {
    expect(later({ rateChanges: [seven, { id: "b", date: "2035-01-01", rate: 4.5 }] })).toBe("Over time the payment lies between 1,062.12 and 1,321.76.");
    expect(later({ type: "interestOnly", ioYears: 5, ioMonths: 0, rateChanges: [seven] })).toBe("Over time the payment lies between 1,000.00 and 1,413.56.");
    // 1,666.67 of principal each time: the last one bears 3% on 1,666.27 for a month, the first at 12% bears 1% on 180,000.
    const twice = [{ id: "a", date: "2028-01-01", rate: 12 }, { id: "b", date: "2030-01-01", rate: 3 }];
    expect(later({ type: "fixedPrincipal", termYears: 10, rateChanges: twice })).toBe("Over time the payment lies between 1,670.44 and 3,466.67.");
  });

  it("does not say that it falls when a higher rate lifts it first", () => {
    // 2,666.67 at first, 3,466.67 once the rate has doubled, 1,682.93 at the end.
    const doubled = { type: "fixedPrincipal", termYears: 10, rateChanges: [{ id: "a", date: "2028-01-01", rate: 12 }] } as const;
    expect(loan({ ...doubled, rateChanges: [...doubled.rateChanges] }).summary.payments).toEqual({ least: 1682_93, most: 3466_67 });
    expect(later({ ...doubled, rateChanges: [...doubled.rateChanges] })).toBe("From February 2028 on the payment is 3,466.67. The payment falls to 1,682.93 by the end.");
  });

  it("says nothing when it stays", () => {
    for (const same of [{}, { extraPeriod: 200 }, { termYears: 0, termMonths: 1 }, { rateChanges: [seven], onRateChange: "end" as const }]) expect(later(same)).toBe("");
  });

  it("stands in the workbook and on paper as well", () => {
    expect(factsOf(loan({ rateChanges: [seven] }))).toContainEqual({ label: "Payment after", minor: 1321_76 });
  });
});

describe("a payment that stays when the rate rises", () => {
  it("is refused when the loan would never end", () => {
    const out = resolve({ ...defaultScenario("x", "2027-01-01"), onRateChange: "end", rateChanges: [{ id: "a", date: "2028-01-01", rate: 9 }] }, 2);
    expect(out.ok).toBe(false);
  });

  it("is fine when extra payments bring it to an end, but then there is nothing to compare with", () => {
    const { summary } = loan({ onRateChange: "end", extraPeriod: 500, rateChanges: [{ id: "a", date: "2028-01-01", rate: 9 }] });
    expect(summary.payoffDate > "2045").toBe(true);
    expect(summary.saved).toBeNull();
  });
});

describe("numbers as people type them", () => {
  it("reads thousands in the other style where cents cannot be meant", () => {
    expect(parseNumber("200.000", ".")).toBe(200000);
    expect(parseNumber("1.250", ".")).toBe(1250);
    expect(parseNumber("0.125", ".")).toBe(0.125);
    // Three decimals are real in Kuwait, and a rate has them too.
    expect(parseNumber("1.250", ".", true, 3)).toBe(1.25);
    expect(parseNumber("6.125", ".", false)).toBe(6.125);
    expect(parseNumber("6,125", ".", false)).toBe(6.125);
    expect(parseNumber("6,125", ",", false)).toBe(6.125);
  });

  it("understands k and m, currencies and other digits", () => {
    expect(parseNumber("250k", ".")).toBe(250000);
    expect(parseNumber("1.2m", ".")).toBe(1200000);
    expect(parseNumber("1,2 M", ",")).toBe(1200000);
    for (const text of ["$200,000", "200,000 €", "CHF 200’000", "Rs. 2,00,000", "200 000 kr", "200,000.00 zł", "A$200,000", "٢٠٠٬٠٠٠", "２００,０００", "₹2,00,000"]) expect(parseNumber(text, "."), text).toBe(200000);
  });

  it("does not guess at anything else", () => {
    for (const text of ["", "-", "abc", "12e6", "200+300", "2026-01-01", "1/2", "20万", "twelve", ".", "."]) expect(parseNumber(text, "."), text).toBeNull();
    expect(parseNumber("-500", ".")).toBe(-500);
    expect(parseNumber("−500", ".")).toBe(-500);
  });

  it("takes no slip of the finger for another number", () => {
    // Each of these once counted as a number, some of them ten or a thousand times too large.
    for (const text of ["12..5", "1.2.3", "1,2,3", "1 2 3", "12,,5", "1,23.50", "1.234 5", "1,234.5.6", "1234,567", "1,2345", "12345,678,901"]) expect(readNumber(text, "."), text).toBeNull();
    for (const text of ["4.1.2", "1,234,567", "4 1"]) expect(readNumber(text, ".", false), text).toBeNull();
  });

  it("waits for the last three digits", () => {
    for (const text of ["1,234,56", "1.234.5", "1,234,", "200 0", "1’234’5", "2,00,0", "1,234,567,8"]) expect(readNumber(text, "."), text).toBe("unfinished");
    expect(parseNumber("1,234,56", ".")).toBeNull();
    expect(["1", "1,", "1,0", "1,000", "1,000,000"].map((text) => readNumber(text, "."))).toEqual([1, 1, 1, 1000, 1_000_000]);
  });

  it("reads groups of three and Indian groups of two", () => {
    for (const text of ["1,234,567", "1.234.567", "1 234 567", "1’234’567", "12,34,567", "1234567"]) expect(parseNumber(text, "."), text).toBe(1234567);
    expect(parseNumber("12,34,567.50", ".")).toBe(1234567.5);
    expect(parseNumber("1.234.567,5", ".")).toBe(1234567.5);
    expect(parseNumber("1234,5", ".")).toBe(1234.5);
    expect(parseNumber(" 1 234,50 ", ",")).toBe(1234.5);
    expect(parseNumber(".5", ".")).toBe(0.5);
    expect(parseNumber("5.", ".")).toBe(5);
    expect(parseNumber("0,000", ".")).toBe(0);
  });

  it("writes amounts the way they are read", () => {
    for (const [currency, locale] of [["USD", "en-US"], ["EUR", "de-DE"], ["CHF", "de-CH"], ["INR", "en-IN"], ["KWD", "en-US"], ["JPY", "ja-JP"], ["SEK", "sv-SE"], ["EUR", "fr-FR"]] as const) {
      const fmt = makeFormatter(currency, locale);
      for (const amount of [0, 7, 200000, 1234567, ...(fmt.digits ? [1199.1, 0.5] : [])]) expect(parseNumber(fmt.field(amount), fmt.decimal, true, fmt.digits), `${amount} in ${locale}`).toBe(amount);
    }
  });

  it("offers the money of every language the site speaks, and counts dong as whole ones", () => {
    const offered = CURRENCIES.map((one) => one.code);
    expect(new Set(offered).size).toBe(offered.length);
    for (const code of ["USD", "SAR", "BDT", "EUR", "INR", "IDR", "JPY", "KRW", "PLN", "BRL", "RUB", "TRY", "UAH", "PKR", "VND", "CNY"]) expect(offered).toContain(code);
    const dong = makeFormatter("VND", "en-US");
    const flat = resolve({ ...defaultScenario("x", "2027-01-01"), amount: 3_200_000_000, rate: 10.5, termYears: 25 }, dong.digits);
    if (!flat.ok) throw new Error(flat.error);
    // Worked out apart from the app, in whole numbers from the first payment to the last.
    expect(dong.money(flat.summary.payment)).toBe("₫30,213,815");
    expect(dong.money(flat.summary.totalInterest)).toBe("₫5,864,143,880");
  });

  it("names months in the language of the page", () => {
    expect(makeFormatter("EUR", "de-DE", "en").monthYear("2057-01-01")).toBe("Jan 2057");
    expect(makeFormatter("EUR", "de-DE", "en").money(119910).replace(/\s/g, " ")).toBe("1.199,10 €");
    expect(makeFormatter("USD", "en-US", "de").month("2057-01-01")).toBe("Januar 2057");
    expect(makeFormatter("USD", "en-GB", "en").date("2057-01-15")).toBe("15 Jan 2057");
    // Bengali has digits of its own. The years of the schedule are written 2057, so the names of the months go with that.
    for (const numbers of ["bn-u-nu-latn", "de-DE"]) expect(makeFormatter("NONE", numbers, "bn").month("2057-01-01")).toMatch(/^\p{Script=Bengali}+ 2057$/u);
    expect(makeFormatter("NONE", "bn-u-nu-latn", "bn").money(20000000)).toBe("2,00,000.00");
  });

  it("says how often a payment falls due, and that a loan paid back in one go is paid once", () => {
    const said = (over: Partial<Scenario>) => {
      const one = loan(over);
      return each(makeFormatter("NONE", "en-US").money(one.summary.payment), one);
    };
    expect(said({})).toBe("1,199.10 a month");
    // 200,000 and half a percent of it.
    expect(said({ termYears: 0, termMonths: 1 })).toBe("201,000.00 once");
    // 200,000 and one and a half percent of it, after three months.
    expect(said({ termYears: 0, termMonths: 3, frequency: "quarterly" })).toBe("203,000.00 once");
  });

  it("counts a few weekly payments in weeks", () => {
    expect(describePeriods(1, "weekly")).toBe("1 week");
    expect(describePeriods(2, "biweekly")).toBe("4 weeks");
    expect(describePeriods(1, "semimonthly")).toBe("15 days");
    expect(describePeriods(26, "weekly")).toBe("6 months");
  });
});
