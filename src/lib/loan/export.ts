import { rollupByYear, type ScheduleRow, type ScheduleTotals } from "./engine";
import { FREQUENCY_LABELS, describePeriods } from "./format";
import { fromMinor, minorToPlain } from "./money";
import type { Resolved } from "./scenario";
import { buildXlsx, type Cell, type Sheet } from "./xlsx";

export const SCHEDULE_COLUMNS = [
  "Period",
  "Date",
  "Rate %",
  "Payment",
  "Principal",
  "Interest",
  "Extra payment",
  "Loan fee",
  "Property tax",
  "Insurance",
  "Other charges",
  "Total paid",
  "Balance",
] as const;

export const rowTotalPaid = (row: Pick<ScheduleRow, "payment" | "extra" | "fee" | "tax" | "insurance" | "other">) =>
  row.payment + row.extra + row.fee + row.tax + row.insurance + row.other;

const totalsPaid = (t: ScheduleTotals) => t.payments + t.extra + t.fee + t.tax + t.insurance + t.other;

const csvCell = (value: string | number) => {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/**
 * The schedule as CSV. Amounts are plain decimals with a point and no symbol or grouping, so any
 * spreadsheet reads them as numbers. The last line is a totals row.
 */
export function scheduleCsv(resolved: Resolved): string {
  const { schedule, digits } = resolved;
  const m = (minor: number) => minorToPlain(minor, digits);
  const lines: (string | number)[][] = [[...SCHEDULE_COLUMNS]];
  for (const row of schedule.rows) {
    lines.push([row.n, row.date, row.rate, m(row.payment), m(row.principal), m(row.interest), m(row.extra), m(row.fee), m(row.tax), m(row.insurance), m(row.other), m(rowTotalPaid(row)), m(row.balance)]);
  }
  const t = schedule.totals;
  lines.push(["Total", "", "", m(t.payments), m(t.principal), m(t.interest), m(t.extra), m(t.fee), m(t.tax), m(t.insurance), m(t.other), m(totalsPaid(t)), ""]);
  return lines.map((line) => line.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/** Label and value pairs describing the loan, shared by the XLSX summary sheet and the print report. */
export function summaryPairs(resolved: Resolved): { label: string; minor?: number; text?: string; rate?: number }[] {
  const { summary: s, scenario, spec } = resolved;
  const typeLabel = { standard: "Standard amortizing", interestOnly: "Interest-only, then amortizing", fixedPrincipal: "Fixed principal" }[scenario.type];
  const compounding = {
    same: "Same as payment frequency",
    monthly: "Monthly",
    quarterly: "Quarterly",
    semiannual: "Semi-annual",
    annual: "Annual",
    daily: "Daily",
  }[scenario.compounding];
  const pairs: { label: string; minor?: number; text?: string; rate?: number }[] = [
    { label: "Scenario", text: scenario.name },
    { label: "Loan amount", minor: s.loanAmount },
    { label: "Starting balance (with financed fees)", minor: s.principal },
    { label: "Annual interest rate %", rate: s.rate },
    { label: "Term", text: `${describePeriods(s.scheduledPeriods, scenario.frequency)} (${s.scheduledPeriods} payments)` },
    { label: "Start date", text: scenario.startDate },
    { label: "Payment frequency", text: FREQUENCY_LABELS[scenario.frequency].label },
    { label: "Compounding", text: compounding },
    { label: "Repayment type", text: typeLabel },
    { label: "Payment (principal and interest)", minor: s.payment },
  ];
  if (s.laterPayment !== null) {
    pairs.push({ label: scenario.type === "interestOnly" ? "Payment after the interest-only period" : "Last payment", minor: s.laterPayment });
  }
  pairs.push(
    { label: "Final payment", minor: s.finalPayment },
    { label: "Payment with fees and charges", minor: s.outlayPerPeriod },
    { label: "Number of payments made", text: String(s.periods) },
    { label: "Payoff date", text: s.payoffDate },
    { label: "Total interest", minor: s.totalInterest },
    { label: "Up-front fees", minor: s.upfrontFee },
    { label: "Recurring loan fees", minor: resolved.schedule.totals.fee },
    { label: "Total cost (amount borrowed + interest + fees)", minor: s.totalCost },
    { label: "Property tax, insurance and other charges", minor: s.totalCharges },
    { label: "Extra payments", minor: resolved.schedule.totals.extra },
    { label: "Interest per 1.00 of principal", text: s.interestRatio.toFixed(4) },
  );
  if (s.effective) pairs.push({ label: "Effective annual cost % (estimate)", rate: s.effective.effective }, { label: "Nominal annual cost % (estimate)", rate: s.effective.nominal });
  if (s.saved) {
    pairs.push({ label: "Interest saved by extra payments", minor: s.saved.interest }, { label: "Payments saved by extra payments", text: String(s.saved.periods) });
  }
  if (spec.rateChanges.length) pairs.push({ label: "Rate changes", text: spec.rateChanges.map((c) => `${c.date}: ${c.rate}%`).join("; ") });
  pairs.push({ label: "Note", text: "Estimates for illustration only. Not financial advice or a lender's quote." });
  return pairs;
}

/** The schedule, a yearly roll-up and a summary as an .xlsx workbook. */
export function scheduleXlsx(resolved: Resolved): Uint8Array {
  const { schedule, digits } = resolved;
  const money = (minor: number): Cell => ({ value: fromMinor(minor, digits), style: "money" });
  const bold = (value: string): Cell => ({ value, style: "bold" });

  const rows: Cell[][] = [SCHEDULE_COLUMNS.map(bold)];
  for (const row of schedule.rows) {
    rows.push([row.n, row.date, { value: row.rate, style: "rate" }, money(row.payment), money(row.principal), money(row.interest), money(row.extra), money(row.fee), money(row.tax), money(row.insurance), money(row.other), money(rowTotalPaid(row)), money(row.balance)]);
  }
  const t = schedule.totals;
  rows.push([bold("Total"), null, null, money(t.payments), money(t.principal), money(t.interest), money(t.extra), money(t.fee), money(t.tax), money(t.insurance), money(t.other), money(totalsPaid(t)), null]);

  const years: Cell[][] = [["Year", "Payments", "Payment", "Principal", "Interest", "Extra payment", "Fees and charges", "Total paid", "Balance at year end"].map(bold)];
  for (const y of rollupByYear(schedule.rows)) {
    const charges = y.fee + y.tax + y.insurance + y.other;
    years.push([y.year, y.count, money(y.payments), money(y.principal), money(y.interest), money(y.extra), money(charges), money(y.payments + y.extra + charges), money(y.balance)]);
  }

  const summary: Cell[][] = [[bold("LoanLens summary"), null]];
  for (const pair of summaryPairs(resolved)) {
    summary.push([pair.label, pair.minor !== undefined ? money(pair.minor) : pair.rate !== undefined ? { value: pair.rate, style: "rate" } : (pair.text ?? "")]);
  }

  const sheets: Sheet[] = [
    { name: "Schedule", rows, widths: [8, 12, 8, 14, 14, 14, 14, 12, 13, 12, 14, 14, 16], frozenRows: 1 },
    { name: "By year", rows: years, widths: [8, 10, 14, 14, 14, 14, 16, 14, 18], frozenRows: 1 },
    { name: "Summary", rows: summary, widths: [46, 32] },
  ];
  return buildXlsx(sheets, digits);
}

export function fileStem(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `loanlens-${slug || "schedule"}`;
}
