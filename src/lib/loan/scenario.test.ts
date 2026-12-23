import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { scheduleCsv, scheduleXlsx } from "./export";
import { factsOf } from "./facts";
import { describeMonths, describePeriods, makeFormatter, parseNumber } from "./format";
import { decodeShare, defaultScenario, encodeShare, resolve, sanitizeScenario, type Resolved, type Scenario } from "./scenario";
import { dateCell } from "./xlsx";

const make = (over: Partial<Scenario> = {}): Scenario => ({ ...defaultScenario("Test", "2026-01-15"), ...over });
const ok = (scenario: Scenario, digits = 2): Resolved => {
  const out = resolve(scenario, digits);
  if (!out.ok) throw new Error(out.error);
  return out;
};

describe("resolve", () => {
  it("summarises the default loan", () => {
    const { summary } = ok(make());
    expect(summary).toMatchObject({
      loanAmount: 200_000_00,
      principal: 200_000_00,
      payment: 1199_10,
      periods: 360,
      totalInterest: 231_677_04,
      totalCost: 431_677_04,
      payoffDate: "2056-01-15",
      saved: null,
    });
    expect(summary.interestRatio).toBeCloseTo(1.158385, 5);
  });

  it("works out the loan from a price and a down payment", () => {
    expect(ok(make({ amountMode: "price", price: 250_000, downMode: "percent", down: 20 })).summary.loanAmount).toBe(200_000_00);
    expect(ok(make({ amountMode: "price", price: 250_000, downMode: "amount", down: 30_000 })).summary.loanAmount).toBe(220_000_00);
    expect(resolve(make({ amountMode: "price", price: 250_000, downMode: "percent", down: 100 }), 2).ok).toBe(false);
  });

  it("adds a financed fee to the balance and a paid fee to the cost", () => {
    const financed = ok(make({ upfrontFee: 4000, financeFee: true })).summary;
    expect(financed.principal).toBe(204_000_00);
    expect(financed.payment).toBe(1223_08); // 204,000 at 6% over 30 years
    expect(financed.totalCost).toBe(200_000_00 + financed.totalInterest + 4000_00);
    const paid = ok(make({ upfrontFee: 4000, financeFee: false })).summary;
    expect(paid.principal).toBe(200_000_00);
    expect(paid.totalFees).toBe(4000_00);
    expect(paid.effective!.nominal).toBeGreaterThan(6.18);
    expect(paid.effective!.nominal).toBeLessThan(6.2);
  });

  it("spreads yearly and monthly charges over the payment frequency", () => {
    const monthly = ok(make({ taxYear: 3600, insuranceYear: 1200, otherMonth: 50, periodFee: 5 })).summary;
    expect(monthly).toMatchObject({ taxPerPeriod: 300_00, insurancePerPeriod: 100_00, otherPerPeriod: 50_00, feePerPeriod: 5_00 });
    expect(monthly.outlayPerPeriod).toBe(1199_10 + 455_00);
    expect(monthly.totalFees).toBe(5_00 * 360);
    expect(monthly.totalCharges).toBe(450_00 * 360);
    const biweekly = ok(make({ frequency: "biweekly", taxYear: 3600, otherMonth: 50 })).summary;
    expect(biweekly.taxPerPeriod).toBe(138_46); // 3,600 / 26
    expect(biweekly.otherPerPeriod).toBe(23_08); // 50 x 12 / 26
  });

  it("reports time and interest saved by extra payments", () => {
    const { summary } = ok(make({ extraPeriod: 100 }));
    expect(summary.periods).toBe(295);
    expect(summary.saved).toMatchObject({ periods: 65, months: 65, basePayoffDate: "2056-01-15", baseInterest: 231_677_04 });
    expect(summary.saved!.interest).toBe(231_677_04 - summary.totalInterest);
    expect(summary.saved!.interest).toBeGreaterThan(40_000_00);
  });

  it("solves for the amount", () => {
    const out = ok(make({ solve: "amount", targetPayment: 1199.1 }));
    expect(Math.abs(out.summary.loanAmount - 200_000_00)).toBeLessThan(100);
    expect(out.summary.payment).toBe(1199_10);
    expect(out.schedule.rows[out.schedule.rows.length - 1].balance).toBe(0);
    const priced = ok(make({ solve: "amount", targetPayment: 1199.1, amountMode: "price", downMode: "percent", down: 20 }));
    expect(Math.abs(priced.solved.price! - 250_000_00)).toBeLessThan(200);
  });

  it("solves for the term", () => {
    const out = ok(make({ solve: "term", targetPayment: 1299.1 }));
    expect(out.summary.scheduledPeriods).toBe(295);
    expect(out.summary.payment).toBe(1299_10);
    expect(out.summary.payoffDate).toBe("2050-08-15");
    const tooLow = resolve(make({ solve: "term", targetPayment: 900 }), 2);
    expect(tooLow.ok).toBe(false);
  });

  it("solves for the rate", () => {
    const out = ok(make({ solve: "rate", targetPayment: 1199.1, rate: 1 }));
    expect(out.summary.rate).toBeCloseTo(6, 3);
    expect(out.summary.payment).toBe(1199_10);
    expect(resolve(make({ solve: "rate", targetPayment: 100 }), 2).ok).toBe(false);
  });

  it("rejects inputs that cannot be worked out", () => {
    expect(resolve(make({ amount: 0 }), 2).ok).toBe(false);
    expect(resolve(make({ termYears: 0, termMonths: 0 }), 2).ok).toBe(false);
    expect(resolve(make({ type: "interestOnly", ioYears: 30 }), 2).ok).toBe(false);
    expect(resolve(make({ startDate: "2026-02-31" }), 2).ok).toBe(false);
  });

  it("uses the currency's minor unit", () => {
    const yen = ok(make({ amount: 30_000_000, rate: 1.5, termYears: 35 }), 0);
    expect(yen.summary.payment).toBe(91_855);
  });
});

describe("sharing", () => {
  it("round-trips scenarios through a link", () => {
    const a = make({ name: "Fixed 30", extraPeriod: 100, lumps: [{ id: "x", date: "2027-06-01", amount: 5000 }] });
    const b = make({ name: "Canadian", compounding: "semiannual", termYears: 25, rateChanges: [{ id: "y", date: "2031-01-15", rate: 7.25 }] });
    const encoded = encodeShare({ scenarios: [a, b], currency: "CAD", locale: "fr-FR" });
    expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    const decoded = decodeShare(encoded)!;
    expect(decoded.currency).toBe("CAD");
    expect(decoded.locale).toBe("fr-FR");
    const strip = (s: Scenario) => ({ ...s, id: "", lumps: s.lumps.map((l) => ({ ...l, id: "" })), rateChanges: s.rateChanges.map((c) => ({ ...c, id: "" })) });
    expect(decoded.scenarios.map(strip)).toEqual([a, b].map(strip));
  });

  it("ignores broken links and unsafe values", () => {
    expect(decodeShare("not-a-link")).toBeNull();
    expect(decodeShare("")).toBeNull();
    const cleaned = sanitizeScenario({ rate: 9999, frequency: "hourly", amount: "lots", termYears: -3, lumps: [{ date: "nope", amount: 5 }] });
    expect(cleaned).toMatchObject({ rate: 100, frequency: "monthly", amount: 200000, termYears: 0, lumps: [] });
  });
});

describe("export", () => {
  const resolved = ok(make({ extraPeriod: 100, periodFee: 5, taxYear: 3600, upfrontFee: 1500 }));

  it("writes a CSV whose totals row equals the summary", () => {
    const csv = scheduleCsv(resolved);
    const lines = csv.trim().split("\r\n");
    expect(lines[0]).toBe("Period,Date,Rate %,Payment,Principal,Interest,Extra payment,Loan fee,Property tax,Insurance,Other charges,Total paid,Balance");
    expect(lines).toHaveLength(resolved.schedule.rows.length + 2);
    expect(lines[1]).toBe("1,2026-02-15,6,1199.10,199.10,1000.00,100.00,5.00,300.00,0.00,0.00,1604.10,199700.90");
    const cents = (text: string) => Math.round(Number(text) * 100);
    const body = lines.slice(1, -1).map((line) => line.split(","));
    const total = lines[lines.length - 1].split(",");
    expect(total[0]).toBe("Total");
    for (const column of [3, 4, 5, 6, 7, 8, 11]) {
      expect(cents(total[column])).toBe(body.reduce((sum, cells) => sum + cents(cells[column]), 0));
    }
    expect(cents(total[5])).toBe(resolved.summary.totalInterest);
    expect(cents(total[4]) + cents(total[6])).toBe(resolved.summary.principal);
    expect(cents(total[7]) + 1500_00).toBe(resolved.summary.totalFees);
    expect(body[body.length - 1][12]).toBe("0.00");
  });

  it("writes a readable XLSX workbook", () => {
    const files = unzipSync(scheduleXlsx(resolved));
    expect(Object.keys(files).sort()).toEqual([
      "[Content_Types].xml",
      "_rels/.rels",
      "xl/_rels/workbook.xml.rels",
      "xl/styles.xml",
      "xl/workbook.xml",
      "xl/worksheets/sheet1.xml",
      "xl/worksheets/sheet2.xml",
      "xl/worksheets/sheet3.xml",
    ]);
    expect(strFromU8(files["xl/workbook.xml"])).toContain('<sheet name="Schedule" sheetId="1"');
    const sheet = strFromU8(files["xl/worksheets/sheet1.xml"]);
    expect(sheet).toContain('<c r="D2" s="1"><v>1199.1</v></c>');
    expect(sheet).toContain(`<row r="${resolved.schedule.rows.length + 2}">`);
    expect(strFromU8(files["xl/styles.xml"])).toContain('formatCode="#,##0.00"');
  });

  it("writes dates that a spreadsheet can sort and count with", () => {
    // Excel shows 15 February 2026 as day 46068: 45658 is 1 January 2025, plus 365, plus 31, plus 14.
    expect(dateCell("2025-01-01")).toEqual({ value: 45658, style: "date" });
    const files = unzipSync(scheduleXlsx(resolved));
    expect(strFromU8(files["xl/worksheets/sheet1.xml"])).toContain('<c r="B2" s="4"><v>46068</v></c>');
    // The fifth cell style is number format 14, the short date of the reader's own country.
    expect(strFromU8(files["xl/styles.xml"]).match(/<xf numFmtId="(\d+)"[^>]*xfId="0"[^>]*>/g)?.[4]).toContain('numFmtId="14"');
  });

  it("says the same in the summary as on the page", () => {
    const facts = factsOf(resolved);
    const said = (label: string) => facts.find((fact) => fact.label === label);
    expect(said("Total interest")?.minor).toBe(resolved.summary.totalInterest);
    expect(said("Payoff date")?.date).toBe(resolved.schedule.rows[resolved.schedule.rows.length - 1].date);
    expect(said("Total cost (amount borrowed + interest + fees)")?.minor).toBe(200000_00 + resolved.summary.totalInterest + 1500_00 + resolved.schedule.totals.fee);
    // What is not there is not said: this loan has no fee added to it.
    expect(said("Starting balance (with financed fees)")).toBeUndefined();
    const sheet = strFromU8(unzipSync(scheduleXlsx(resolved))["xl/worksheets/sheet3.xml"]);
    expect(sheet).toContain(`<v>${resolved.summary.totalInterest / 100}</v>`);
  });

  it("says what the figures leave out, in lines that fit the sheet", () => {
    const files = unzipSync(scheduleXlsx(resolved));
    const sheet = strFromU8(files["xl/worksheets/sheet3.xml"]);
    const notes = [...sheet.matchAll(/<c r="A\d+" s="5" t="inlineStr"><is><t xml:space="preserve">([^<]*)</g)].map((found) => found[1]);
    expect(notes).toHaveLength(2);
    expect(notes[0]).toMatch(/^LoanLens does arithmetic/);
    expect(notes[1]).toMatch(/Penalties for paying early, taxes, exchange rates and inflation are not in the figures\.$/);
    // Cell style 5 breaks lines, and the long notes do not stretch the column of the names.
    expect(strFromU8(files["xl/styles.xml"]).split("<cellXfs")[1].split("<xf ")[6]).toContain('wrapText="1"');
    expect(Number(sheet.match(/<col min="1" max="1" width="(\d+)"/)?.[1])).toBeLessThan(70);
  });
});

describe("formatting", () => {
  it("formats money for a currency and number format", () => {
    const usd = makeFormatter("USD", "en-US");
    expect(usd.money(119910)).toBe("$1,199.10");
    expect(usd.digits).toBe(2);
    const eur = makeFormatter("EUR", "de-DE");
    expect(eur.money(119910).replace(/\s/g, " ")).toBe("1.199,10 €");
    expect(eur.decimal).toBe(",");
    expect(makeFormatter("JPY", "en-US").digits).toBe(0);
    expect(makeFormatter("KWD", "en-US").digits).toBe(3);
    expect(makeFormatter("NONE", "en-US").money(119910)).toBe("1,199.10");
    expect(usd.date("2056-01-15")).toBe("Jan 15, 2056");
  });

  it("reads numbers typed in either style", () => {
    expect(parseNumber("200,000", ".")).toBe(200000);
    expect(parseNumber("1,199.10", ".")).toBe(1199.1);
    expect(parseNumber("$ 1 234,5", ",")).toBe(1234.5);
    expect(parseNumber("1.234,56", ",")).toBe(1234.56);
    expect(parseNumber("6.5", ",")).toBe(6.5);
    expect(parseNumber("6,5", ".")).toBe(6.5);
    expect(parseNumber("200.000", ",")).toBe(200000);
    expect(parseNumber("", ".")).toBeNull();
    expect(parseNumber("abc", ".")).toBeNull();
  });

  it("describes lengths of time", () => {
    expect(describePeriods(360, "monthly")).toBe("30 years");
    expect(describePeriods(295, "monthly")).toBe("24 years 7 months");
    expect(describePeriods(780, "biweekly")).toBe("30 years");
    expect(describeMonths(18)).toBe("1 year 6 months");
    expect(describeMonths(0)).toBe("0 months");
  });
});
