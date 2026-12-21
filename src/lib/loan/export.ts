import { rtl, t as translate } from "../../i18n";
import { rollupByYear, type ScheduleRow, type ScheduleTotals } from "./engine";
import { FREQUENCY_LABELS, termWithPayments } from "./format";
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
  const lines: (string | number)[][] = [SCHEDULE_COLUMNS.map((key) => translate(key))];
  for (const row of schedule.rows) {
    lines.push([row.n, row.date, row.rate, m(row.payment), m(row.principal), m(row.interest), m(row.extra), m(row.fee), m(row.tax), m(row.insurance), m(row.other), m(rowTotalPaid(row)), m(row.balance)]);
  }
  const t = schedule.totals;
  lines.push([translate("Total"), "", "", m(t.payments), m(t.principal), m(t.interest), m(t.extra), m(t.fee), m(t.tax), m(t.insurance), m(t.other), m(totalsPaid(t)), ""]);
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
    { label: "Term", text: termWithPayments(s.scheduledPeriods, scenario.frequency) },
    { label: "Start date", text: scenario.startDate },
    { label: "Payment frequency", text: translate(FREQUENCY_LABELS[scenario.frequency].label) },
    { label: "Compounding", text: translate(compounding) },
    { label: "Repayment type", text: translate(typeLabel) },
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
  pairs.push({ label: "Note", text: translate("Estimates for illustration only. Not financial advice or a lender's quote.") });
  return pairs;
}

/** The schedule, a yearly roll-up and a summary as an .xlsx workbook. */
export function scheduleXlsx(resolved: Resolved): Uint8Array {
  const { schedule, digits } = resolved;
  const money = (minor: number): Cell => ({ value: fromMinor(minor, digits), style: "money" });
  const bold = (key: string): Cell => ({ value: translate(key), style: "bold" });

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
    summary.push([translate(pair.label), pair.minor !== undefined ? money(pair.minor) : pair.rate !== undefined ? { value: pair.rate, style: "rate" } : (pair.text ?? "")]);
  }

  const sheets: Sheet[] = [
    { name: translate("Schedule"), rows, widths: [8, 12, 8, 14, 14, 14, 14, 12, 13, 12, 14, 14, 16], frozenRows: 1 },
    { name: translate("By year"), rows: years, widths: [8, 10, 14, 14, 14, 14, 16, 14, 18], frozenRows: 1 },
    { name: translate("Summary"), rows: summary, widths: [46, 32] },
  ];
  // Give translated headers enough space without touching numeric cells or ISO dates.
  for (const sheet of sheets) {
    const widths = sheet.widths!;
    const wide = (value: string) => [...value].reduce((w, ch) => w + (/[\u2e80-\u9fff\uac00-\ud7af]/u.test(ch) ? 2 : 1), 0);
    for (const row of sheet === sheets[2] ? sheet.rows : [sheet.rows[0]]) {
      row.forEach((cell, index) => {
        const text = typeof cell === "object" && cell !== null ? cell.value : cell;
        if (typeof text === "string") widths[index] = Math.max(widths[index], Math.min(95, wide(text) + 4));
      });
    }
    sheet.rtl = rtl();
  }
  return buildXlsx(sheets, digits);
}

export function fileStem(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `loanlens-${slug || "schedule"}`;
}
