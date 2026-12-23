import { rtl, t as translate } from "../../i18n";
import { arithmetic, leftOut } from "../terms";
import { rollupByYear, type ScheduleRow, type ScheduleTotals } from "./engine";
import { type Fact, factsOf } from "./facts";
import { fromMinor, minorToPlain } from "./money";
import type { Resolved } from "./scenario";
import { buildXlsx, type Cell, dateCell, type Sheet } from "./xlsx";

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

/** The schedule, a yearly roll-up and a summary as an .xlsx workbook. */
export function scheduleXlsx(resolved: Resolved): Uint8Array {
  const { schedule, digits } = resolved;
  const money = (minor: number): Cell => ({ value: fromMinor(minor, digits), style: "money" });
  const bold = (key: string): Cell => ({ value: translate(key), style: "bold" });

  const rows: Cell[][] = [SCHEDULE_COLUMNS.map(bold)];
  for (const row of schedule.rows) {
    rows.push([row.n, dateCell(row.date), { value: row.rate, style: "rate" }, money(row.payment), money(row.principal), money(row.interest), money(row.extra), money(row.fee), money(row.tax), money(row.insurance), money(row.other), money(rowTotalPaid(row)), money(row.balance)]);
  }
  const t = schedule.totals;
  rows.push([bold("Total"), null, null, money(t.payments), money(t.principal), money(t.interest), money(t.extra), money(t.fee), money(t.tax), money(t.insurance), money(t.other), money(totalsPaid(t)), null]);

  const years: Cell[][] = [["Year", "Payments", "Payment", "Principal", "Interest", "Extra payment", "Fees and charges", "Total paid", "Balance at year end"].map(bold)];
  for (const y of rollupByYear(schedule.rows)) {
    const charges = y.fee + y.tax + y.insurance + y.other;
    years.push([y.year, y.count, money(y.payments), money(y.principal), money(y.interest), money(y.extra), money(charges), money(y.payments + y.extra + charges), money(y.balance)]);
  }

  const factCell = ({ minor, rate, date, text }: Fact): Cell => (minor !== undefined ? money(minor) : rate !== undefined ? { value: rate, style: "rate" } : date !== undefined ? dateCell(date) : (text ?? ""));
  const note = (key: string): Cell => ({ value: translate(key), style: "note" });
  const summary: Cell[][] = [[bold("LoanLens summary"), null], ...factsOf(resolved).map((fact) => [translate(fact.label), factCell(fact)]), [], [note(arithmetic)], [note(leftOut)]];

  const sheets: Sheet[] = [
    { name: translate("Schedule"), rows, widths: [8, 12, 8, 14, 14, 14, 14, 12, 13, 12, 14, 14, 16], frozenRows: 1 },
    { name: translate("By year"), rows: years, widths: [8, 10, 14, 14, 14, 14, 16, 14, 18], frozenRows: 1 },
    { name: translate("Summary"), rows: summary, widths: [46, 32] },
  ];
  // Give translated headers enough space without touching numeric cells or ISO dates.
  for (const sheet of sheets) {
    const widths = sheet.widths!;
    const wide = (value: string) => [...value].reduce((w, ch) => w + (/[\u2e80-\u9fff\uac00-\ud7af]/u.test(ch) ? 2 : 1), 0);
    // The notes at the end of the summary break into lines instead.
    for (const row of sheet === sheets[2] ? sheet.rows.filter((row) => row.length > 1) : [sheet.rows[0]]) {
      row.forEach((cell, index) => {
        const text = typeof cell === "object" && cell !== null ? cell.value : cell;
        if (typeof text === "string") widths[index] = Math.max(widths[index], Math.min(95, wide(text) + 4));
      });
    }
    sheet.rtl = rtl();
  }
  return buildXlsx(sheets, digits);
}
