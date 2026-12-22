import { addDays } from "./dates";
import type { ScheduleRow } from "./engine";

export interface CalendarEntry {
  /** Stays the same when the file is made again, so a calendar replaces the entry instead of adding a second one. */
  uid: string;
  date: string;
  title: string;
  text: string;
}

export interface CalendarOptions {
  name: string;
  /** Days before the date on which the calendar reminds, or null for no reminder. */
  remindDays: number | null;
  /** The moment the file is made, as an ISO date and time. */
  stamp: string;
  /** BCP 47 code of the words in it. */
  language: string;
}

const escaped = (text: string) => text.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/;/g, "\\;").replace(/,/g, "\\,");

/** RFC 5545: a line has at most 75 bytes, longer ones go on after a line break and a space. Characters are never cut in two. */
export function fold(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let part = "";
  let size = 0;
  for (const character of line) {
    const bytes = encoder.encode(character).length;
    if (size + bytes > (parts.length ? 74 : 75)) {
      parts.push(part);
      part = "";
      size = 0;
    }
    part += character;
    size += bytes;
  }
  parts.push(part);
  return parts.join("\r\n ");
}

const compact = (iso: string) => iso.replace(/-/g, "");

/** An iCalendar file with one all-day entry for each date. */
export function calendarFile(entries: readonly CalendarEntry[], { name, remindDays, stamp, language }: CalendarOptions): string {
  const made = `${stamp.slice(0, 19).replace(/[-:]/g, "")}Z`;
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//LoanLens//Payment dates//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${escaped(name)}`];
  for (const entry of entries) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${entry.uid}`,
      `DTSTAMP:${made}`,
      `DTSTART;VALUE=DATE:${compact(entry.date)}`,
      // The end of an all-day entry is the day after it.
      `DTEND;VALUE=DATE:${compact(addDays(entry.date, 1))}`,
      `SUMMARY;LANGUAGE=${language}:${escaped(entry.title)}`,
    );
    if (entry.text) lines.push(`DESCRIPTION;LANGUAGE=${language}:${escaped(entry.text)}`);
    // A payment date does not make anybody busy.
    lines.push("TRANSP:TRANSPARENT");
    if (remindDays !== null) lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escaped(entry.title)}`, remindDays === 0 ? "TRIGGER:PT9H" : `TRIGGER:-P${remindDays}D`, "END:VALARM");
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return `${lines.map(fold).join("\r\n")}\r\n`;
}

/** The payments that go into the file: `count` of them from a day on, or all that are left. */
export function upcoming(rows: readonly ScheduleRow[], from: string, count: number | null): ScheduleRow[] {
  const left = rows.filter((row) => row.date >= from);
  return count === null ? left : left.slice(0, count);
}

/** A short, stable mark for a loan, so that two loans never share their entries. */
export function markOf(text: string): string {
  let hash = 0x811c9dc5;
  for (const character of text) hash = Math.imul(hash ^ (character.codePointAt(0) as number), 0x01000193) >>> 0;
  return hash.toString(36);
}
