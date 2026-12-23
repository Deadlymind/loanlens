"use client";
import { locale, t } from "@/i18n";
import { fileName, save, toast } from "@/kit";
import { calendarFile, markOf, upcoming } from "@/lib/loan/calendar";
import { type Formatter, FREQUENCY_LABELS } from "@/lib/loan/format";
import type { Resolved } from "@/lib/loan/scenario";
import { nameOf } from "@/lib/say";

/** The loan under the name it has on the page, for everything that leaves it. */
export const named = (resolved: Resolved): Resolved => ({ ...resolved, scenario: { ...resolved.scenario, name: nameOf(resolved.scenario) } });

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** The writer of Excel files comes along only when it is needed. */
export async function fileOf(kind: "xlsx" | "csv", resolved: Resolved): Promise<File> {
  const { scheduleCsv, scheduleXlsx } = await import("@/lib/loan/export");
  const loan = named(resolved);
  const name = fileName(loan.scenario.name, kind, "loan");
  // The mark at the start tells Excel that the words are UTF-8.
  if (kind === "csv") return new File([`\uFEFF${scheduleCsv(loan)}`], name, { type: "text/csv" });
  return new File([scheduleXlsx(loan) as Uint8Array<ArrayBuffer>], name, { type: XLSX });
}

let latest = "";
/** Saves a file once, also when somebody clicks twice. Another kind of file right after it is another wish. */
export async function download(kind: "xlsx" | "csv" | "ics", make: () => File | Promise<File>): Promise<void> {
  if (latest === kind) return;
  latest = kind;
  try {
    const file = await make();
    save(file, file.name);
  } catch {
    toast.error(t("The file could not be made. Reload the page and try again."));
  } finally {
    setTimeout(() => {
      if (latest === kind) latest = "";
    }, 600);
  }
}

export interface Dates {
  from: string;
  count: number | null;
  remindDays: number | null;
  amounts: boolean;
}

/** The dates of the payments for a calendar. */
export function calendarOf(resolved: Resolved, { from, count, remindDays, amounts }: Dates, fmt: Formatter): File {
  const loan = named(resolved);
  const { name } = loan.scenario;
  const { rows } = loan.schedule;
  // Two loans never share their entries, and the same loan replaces its own.
  const mark = markOf(`${name} ${loan.scenario.startDate} ${loan.summary.loanAmount} ${FREQUENCY_LABELS[loan.scenario.frequency].noun}`);
  const entries = upcoming(rows, from, count).map((row) => {
    const paid = fmt.money(row.payment + row.extra + row.fee + row.tax + row.insurance + row.other);
    return {
      uid: `${mark}-${row.n}@loanlens.deadlymind.com`,
      date: row.date,
      title: amounts ? t("{name}: {amount}", { name, amount: paid }) : t("{name}: payment", { name }),
      text: amounts ? t("Payment {number} of {count}. Still owed after it: {balance}.", { number: row.n, count: rows.length, balance: fmt.money(row.balance) }) : t("Payment {number} of {count}", { number: row.n, count: rows.length }),
    };
  });
  const text = calendarFile(entries, { name, remindDays, stamp: new Date().toISOString(), language: locale() });
  return new File([text], fileName(name, "ics", "loan"), { type: "text/calendar" });
}
