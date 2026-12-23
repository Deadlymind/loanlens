"use client";
import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { t } from "@/i18n";
import { parts } from "@/lib/loan/dates";
import { rollupByYear, type ScheduleRow, type YearRow } from "@/lib/loan/engine";
import type { Formatter } from "@/lib/loan/format";
import { nearest, type Profile } from "@/lib/loan/mountain";
import type { Resolved } from "@/lib/loan/scenario";
import { Choice, SelectField } from "../fields";
import { useNarrow } from "../use-narrow";

export type By = "year" | "payment";

/** Only the lines that can be seen are on the page: a weekly loan has thousands. `more` says that there are columns beside the ones in view. */
function useVisible(box: RefObject<HTMLDivElement | null>, count: number) {
  const [view, setView] = useState({ top: 0, height: 560, row: 38, more: false });
  useEffect(() => {
    const node = box.current;
    if (!node) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      setView({ top: node.scrollTop, height: node.clientHeight, row: Number.parseFloat(getComputedStyle(node).getPropertyValue("--row")) || 38, more: node.scrollWidth - node.clientWidth - Math.abs(node.scrollLeft) > 4 });
    };
    const soon = () => {
      frame ||= requestAnimationFrame(read);
    };
    node.addEventListener("scroll", soon, { passive: true });
    const watch = new ResizeObserver(soon);
    watch.observe(node);
    if (node.firstElementChild) watch.observe(node.firstElementChild);
    return () => {
      cancelAnimationFrame(frame);
      node.removeEventListener("scroll", soon);
      watch.disconnect();
    };
  }, [box]);
  const first = Math.min(count, Math.max(0, Math.floor(view.top / view.row) - 10));
  return { row: view.row, more: view.more, first, last: Math.min(count, first + Math.ceil(view.height / view.row) + 20) };
}

/** How much interest was paid by the end of each year. */
function interestSoFar(years: readonly number[]): number[] {
  const sums: number[] = [];
  for (const interest of years) sums.push((sums.at(-1) ?? 0) + interest);
  return sums;
}

type Sums = Pick<ScheduleRow, "principal" | "interest" | "extra" | "fee" | "tax" | "insurance" | "other">;
const charges = (row: Sums) => row.fee + row.tax + row.insurance + row.other;

interface Column {
  id: string;
  name: string;
  /** What stands in a line, and under all of them. */
  year: (line: YearRow, index: number) => string;
  payment: (line: ScheduleRow) => string;
  total: string;
}
/** A phone shows three columns beside the date: these come first, the others when one pushes the table aside. */
const mattersMost = ["owed", "interest", "repaid", "extra", "rate", "charges", "paid", "number", "so-far"];

interface ScheduleProps {
  resolved: Resolved;
  front: Profile;
  /** The next payment of a loan that is running. */
  next: string;
  day: number | null;
  onDay: (day: number) => void;
  by: By;
  setBy: (by: By) => void;
  fmt: Formatter;
}

/** Every payment, or one line for each year. */
export function Schedule({ resolved, front, next, day, onDay, by, setBy, fmt }: ScheduleProps) {
  const { rows, totals, rateEvents } = resolved.schedule;
  const box = useRef<HTMLDivElement>(null);
  const narrow = useNarrow();
  const years = useMemo(() => rollupByYear(rows), [rows]);
  const at = day === null ? rows.findIndex((row) => row.date === next) : nearest(front, day) - 1;
  const { first, last, row: height, more } = useVisible(box, by === "payment" ? rows.length : years.length);

  const goTo = (year: string) => {
    const index = rows.findIndex((row) => row.date.startsWith(year));
    if (index < 0) return;
    setBy("payment");
    onDay(front.days[index + 1]);
  };

  const soFar = useMemo(() => interestSoFar(years.map((year) => year.interest)), [years]);
  const chosenYear = at >= 0 ? parts(rows[at].date).year : null;

  // The line somebody stands on stays in view, whether he came along the mountain, by a year or with the loan itself.
  const here = Math.max(0, by === "payment" ? at : years.findIndex(({ year }) => year === chosenYear));
  useEffect(() => {
    const node = box.current;
    if (!node) return;
    // The names at the top and the sums at the bottom stand still and take a line each.
    const seen = here * height >= node.scrollTop && (here + 3) * height <= node.scrollTop + node.clientHeight;
    if (!seen) node.scrollTo({ top: (here - 2) * height });
  }, [by, here, height]);

  /** The same sum in a line of a year, a line of a payment and the last line. */
  const sum = (id: string, name: string, of: (line: Sums) => number): Column => ({ id, name, year: (line) => fmt.money(of(line)), payment: (line) => fmt.money(of(line)), total: fmt.money(of(totals)) });
  const columns: Column[] = [
    ...(by === "payment" ? [{ id: "number", name: t("No."), year: () => "", payment: (line: ScheduleRow) => fmt.number(line.n), total: fmt.number(rows.length) }] : []),
    ...(by === "payment" && rateEvents.length ? [{ id: "rate", name: t("Interest rate"), year: () => "", payment: (line: ScheduleRow) => fmt.percent(line.rate), total: "" }] : []),
    sum("paid", t("Paid"), (line) => line.principal + line.interest + line.extra + charges(line)),
    sum("interest", t("Interest"), (line) => line.interest),
    sum("repaid", t("Repaid"), (line) => line.principal),
    ...(totals.extra > 0 ? [sum("extra", t("Extra"), (line) => line.extra)] : []),
    ...(charges(totals) > 0 ? [sum("charges", t("Charges"), charges)] : []),
    { id: "owed", name: t("Still owed"), year: (line) => fmt.money(line.balance), payment: (line) => fmt.money(line.balance), total: "" },
    ...(by === "year" ? [{ id: "so-far", name: t("Interest so far"), year: (_: YearRow, index: number) => fmt.money(soFar[index]), payment: () => "", total: "" }] : []),
  ];
  if (narrow) columns.sort((a, b) => mattersMost.indexOf(a.id) - mattersMost.indexOf(b.id));

  return (
    <div className="schedule">
      <div className="tool-bar">
        <Choice
          label={t("Lines")}
          hideLabel
          value={by}
          onChange={setBy}
          options={[
            { value: "year", label: t("By year") },
            { value: "payment", label: t("Every payment") },
          ]}
        />
        <SelectField label={t("Go to year")} value={String(chosenYear ?? years[0].year)} onChange={goTo} options={years.map(({ year }) => ({ value: String(year), label: String(year) }))} />
      </div>
      <div className="scroller" ref={box} role="region" tabIndex={0} aria-label={by === "year" ? t("Payments by year") : t("Every payment")} data-more={more ? "" : undefined}>
        <table aria-rowcount={(by === "year" ? years.length : rows.length) + 2}>
          <thead>
            <tr>
              <th scope="col">{by === "year" ? t("Year") : t("Date")}</th>
              {columns.map((column) => (
                <th key={column.id} scope="col">
                  {column.name}
                </th>
              ))}
            </tr>
          </thead>
          {by === "year" ? (
            <tbody>
              {years.map((year, index) => (
                <tr key={year.year} data-here={year.year === chosenYear ? "" : undefined}>
                  <th scope="row">
                    <button type="button" title={t("Show the payments of {year}", { year: year.year })} onClick={() => goTo(String(year.year))}>
                      {year.year}
                    </button>
                  </th>
                  {columns.map((column) => (
                    <td key={column.id}>{column.year(year, index)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          ) : (
            <tbody>
              {first > 0 ? <tr className="spacer" aria-hidden="true" style={{ height: first * height }} /> : null}
              {rows.slice(first, last).map((row, offset) => {
                const index = first + offset;
                return (
                  <tr key={row.n} aria-rowindex={index + 2} data-here={index === at ? "" : undefined} data-new-year={index > 0 && rows[index - 1].date.slice(0, 4) !== row.date.slice(0, 4) ? "" : undefined}>
                    <th scope="row">
                      <button type="button" title={t("Walk to this payment")} aria-pressed={index === at} onClick={() => onDay(front.days[index + 1])}>
                        {fmt.date(row.date)}
                      </button>
                    </th>
                    {columns.map((column) => (
                      <td key={column.id}>{column.payment(row)}</td>
                    ))}
                  </tr>
                );
              })}
              {last < rows.length ? <tr className="spacer" aria-hidden="true" style={{ height: (rows.length - last) * height }} /> : null}
            </tbody>
          )}
          <tfoot>
            <tr>
              <th scope="row">{t("Total")}</th>
              {columns.map((column) => (
                <td key={column.id}>{column.total}</td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
