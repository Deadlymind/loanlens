import { describe, expect, it } from "vitest";
import { calendarFile, fold, markOf, upcoming } from "./calendar";
import { buildSchedule } from "./engine";
import { defaultScenario, resolve } from "./scenario";

const options = { name: "Boat; the red one", remindDays: 1, stamp: "2027-02-03T04:05:06.789Z", language: "en" };

describe("the calendar file", () => {
  it("is an iCalendar file with one all-day entry for each payment", () => {
    const text = calendarFile([{ uid: "a-1@loanlens", date: "2028-02-29", title: "Payment 1 of 2, 100.00", text: "Interest 1.00\nLeft C:\\ 5" }], options);
    expect(text.split("\r\n")).toEqual([
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//LoanLens//Payment dates//EN",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
      "X-WR-CALNAME:Boat\\; the red one",
      "BEGIN:VEVENT",
      "UID:a-1@loanlens",
      "DTSTAMP:20270203T040506Z",
      "DTSTART;VALUE=DATE:20280229",
      "DTEND;VALUE=DATE:20280301",
      "SUMMARY;LANGUAGE=en:Payment 1 of 2\\, 100.00",
      "DESCRIPTION;LANGUAGE=en:Interest 1.00\\nLeft C:\\\\ 5",
      "TRANSP:TRANSPARENT",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "DESCRIPTION:Payment 1 of 2\\, 100.00",
      "TRIGGER:-P1D",
      "END:VALARM",
      "END:VEVENT",
      "END:VCALENDAR",
      "",
    ]);
  });

  it("goes without a reminder when none is wanted", () => {
    const entry = { uid: "a", date: "2028-01-31", title: "x", text: "" };
    expect(calendarFile([entry], { ...options, remindDays: null })).not.toContain("VALARM");
    expect(calendarFile([entry], { ...options, remindDays: 0 })).toContain("TRIGGER:PT9H");
  });

  it("folds long lines by bytes and never inside a character", () => {
    const line = `SUMMARY:${"Платёж по кредиту 🏡 ".repeat(9)}`;
    const folded = fold(line);
    for (const part of folded.split("\r\n")) expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    expect(folded.split("\r\n ").join("")).toBe(line);
    expect(folded).not.toContain("\ufffd");
    expect(fold("short")).toBe("short");
  });

  it("takes the payments from a day on", () => {
    const loan = resolve({ ...defaultScenario("x", "2027-01-31"), termYears: 1 }, 2);
    if (!loan.ok) throw new Error(loan.error);
    const dates = (count: number | null) => upcoming(loan.schedule.rows, "2027-02-28", count).map((row) => row.date);
    expect(dates(3)).toEqual(["2027-02-28", "2027-03-31", "2027-04-30"]);
    expect(dates(null)).toHaveLength(12);
    expect(upcoming(buildSchedule(loan.spec).rows, "2040-01-01", 5)).toEqual([]);
  });

  it("marks different loans differently, and the same loan the same way", () => {
    expect(markOf("a")).toBe(markOf("a"));
    expect(markOf("a")).not.toBe(markOf("b"));
  });
});
