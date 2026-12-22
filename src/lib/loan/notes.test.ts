import { describe, expect, it } from "vitest";
import { describePeriods, makeFormatter, parseNumber } from "./format";
import { defaultScenario, resolve, type Scenario } from "./scenario";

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

  it("writes amounts the way they are read", () => {
    for (const [currency, locale] of [["USD", "en-US"], ["EUR", "de-DE"], ["CHF", "de-CH"], ["INR", "en-IN"], ["KWD", "en-US"], ["JPY", "ja-JP"], ["SEK", "sv-SE"], ["EUR", "fr-FR"]] as const) {
      const fmt = makeFormatter(currency, locale);
      for (const amount of [0, 7, 200000, 1234567, ...(fmt.digits ? [1199.1, 0.5] : [])]) expect(parseNumber(fmt.field(amount), fmt.decimal, true, fmt.digits), `${amount} in ${locale}`).toBe(amount);
    }
  });

  it("names months in the language of the page", () => {
    expect(makeFormatter("EUR", "de-DE", "en").monthYear("2057-01-01")).toBe("Jan 2057");
    expect(makeFormatter("EUR", "de-DE", "en").money(119910).replace(/\s/g, " ")).toBe("1.199,10 €");
    expect(makeFormatter("USD", "en-US", "de").month("2057-01-01")).toBe("Januar 2057");
    expect(makeFormatter("USD", "en-GB", "en").date("2057-01-15")).toBe("15 Jan 2057");
  });

  it("counts a few weekly payments in weeks", () => {
    expect(describePeriods(1, "weekly")).toBe("1 week");
    expect(describePeriods(2, "biweekly")).toBe("4 weeks");
    expect(describePeriods(1, "semimonthly")).toBe("15 days");
    expect(describePeriods(26, "weekly")).toBe("6 months");
  });
});
