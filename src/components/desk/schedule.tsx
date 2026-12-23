"use client";
import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { t } from "@/i18n";
import { parts } from "@/lib/loan/dates";
import { rollupByYear, type ScheduleRow } from "@/lib/loan/engine";
import type { Formatter } from "@/lib/loan/format";
import { nearest, type Profile } from "@/lib/loan/mountain";
import type { Resolved } from "@/lib/loan/scenario";
import { Choice, SelectField } from "../fields";

export type By = "year" | "payment";

/** Only the lines that can be seen are on the page: a weekly loan has thousands. */
function useVisible(box: RefObject<HTMLDivElement | null>, count: number) {
  const [view, setView] = useState({ top: 0, height: 560, row: 38 });
  useEffect(() => {
    const node = box.current;
    if (!node) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      setView({ top: node.scrollTop, height: node.clientHeight, row: Number.parseFloat(getComputedStyle(node).getPropertyValue("--row")) || 38 });
    };
    const soon = () => {
      frame ||= requestAnimationFrame(read);
    };
    node.addEventListener("scroll", soon, { passive: true });
    const watch = new ResizeObserver(soon);
    watch.observe(node);
    return () => {
      cancelAnimationFrame(frame);
      node.removeEventListener("scroll", soon);
      watch.disconnect();
    };
  }, [box]);
  const first = Math.min(count, Math.max(0, Math.floor(view.top / view.row) - 10));
  return { row: view.row, first, last: Math.min(count, first + Math.ceil(view.height / view.row) + 20) };
}

/** How much interest was paid by the end of each year. */
function interestSoFar(years: readonly number[]): number[] {
  const sums: number[] = [];
  for (const interest of years) sums.push((sums.at(-1) ?? 0) + interest);
  return sums;
}

const charges = (row: Pick<ScheduleRow, "fee" | "tax" | "insurance" | "other">) => row.fee + row.tax + row.insurance + row.other;

interface ScheduleProps {
  resolved: Resolved;
  front: Profile;
  day: number | null;
  onDay: (day: number) => void;
  by: By;
  setBy: (by: By) => void;
  fmt: Formatter;
}

/** Every payment, or one line for each year. */
export function Schedule({ resolved, front, day, onDay, by, setBy, fmt }: ScheduleProps) {
  const { rows, totals, rateEvents } = resolved.schedule;
  const box = useRef<HTMLDivElement>(null);
  const years = useMemo(() => rollupByYear(rows), [rows]);
  const at = day === null ? -1 : nearest(front, day) - 1;
  const { first, last, row: height } = useVisible(box, by === "payment" ? rows.length : years.length);
  const hasExtra = totals.extra > 0;
  const hasCharges = charges(totals) > 0;
  const hasRates = rateEvents.length > 0;

  const goTo = (year: string) => {
    const index = rows.findIndex((row) => row.date.startsWith(year));
    if (index < 0) return;
    setBy("payment");
    onDay(front.days[index + 1]);
    // The list of all payments has to be there before it can scroll.
    requestAnimationFrame(() => box.current?.scrollTo({ top: index * height }));
  };

  const soFar = useMemo(() => interestSoFar(years.map((year) => year.interest)), [years]);
  const chosenYear = at >= 0 ? parts(rows[at].date).year : null;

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
      <div className="scroller" ref={box} role="region" tabIndex={0} aria-label={by === "year" ? t("Payments by year") : t("Every payment")}>
        <table aria-rowcount={(by === "year" ? years.length : rows.length) + 2}>
          {by === "year" ? (
            <>
              <thead>
                <tr>
                  <th scope="col">{t("Year")}</th>
                  <th scope="col">{t("Paid")}</th>
                  <th scope="col">{t("Interest")}</th>
                  <th scope="col">{t("Repaid")}</th>
                  {hasExtra ? <th scope="col">{t("Extra")}</th> : null}
                  {hasCharges ? <th scope="col">{t("Charges")}</th> : null}
                  <th scope="col">{t("Still owed")}</th>
                  <th scope="col">{t("Interest so far")}</th>
                </tr>
              </thead>
              <tbody>
                {years.map((year, index) => (
                  <tr key={year.year} data-here={year.year === chosenYear ? "" : undefined}>
                    <th scope="row">
                      <button type="button" title={t("Show the payments of {year}", { year: year.year })} onClick={() => goTo(String(year.year))}>
                        {year.year}
                      </button>
                    </th>
                    <td>{fmt.money(year.payments + year.extra + charges(year))}</td>
                    <td>{fmt.money(year.interest)}</td>
                    <td>{fmt.money(year.principal)}</td>
                    {hasExtra ? <td>{fmt.money(year.extra)}</td> : null}
                    {hasCharges ? <td>{fmt.money(charges(year))}</td> : null}
                    <td>{fmt.money(year.balance)}</td>
                    <td>{fmt.money(soFar[index])}</td>
                  </tr>
                ))}
              </tbody>
            </>
          ) : (
            <>
              <thead>
                <tr>
                  <th scope="col">{t("Date")}</th>
                  <th scope="col">{t("No.")}</th>
                  {hasRates ? <th scope="col">{t("Rate")}</th> : null}
                  <th scope="col">{t("Paid")}</th>
                  <th scope="col">{t("Interest")}</th>
                  <th scope="col">{t("Repaid")}</th>
                  {hasExtra ? <th scope="col">{t("Extra")}</th> : null}
                  {hasCharges ? <th scope="col">{t("Charges")}</th> : null}
                  <th scope="col">{t("Still owed")}</th>
                </tr>
              </thead>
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
                      <td>{fmt.number(row.n)}</td>
                      {hasRates ? <td>{fmt.percent(row.rate)}</td> : null}
                      <td>{fmt.money(row.payment + row.extra + charges(row))}</td>
                      <td>{fmt.money(row.interest)}</td>
                      <td>{fmt.money(row.principal)}</td>
                      {hasExtra ? <td>{fmt.money(row.extra)}</td> : null}
                      {hasCharges ? <td>{fmt.money(charges(row))}</td> : null}
                      <td>{fmt.money(row.balance)}</td>
                    </tr>
                  );
                })}
                {last < rows.length ? <tr className="spacer" aria-hidden="true" style={{ height: (rows.length - last) * height }} /> : null}
              </tbody>
            </>
          )}
          <tfoot>
            <tr>
              <th scope="row">{t("Total")}</th>
              {by === "payment" ? <td>{fmt.number(rows.length)}</td> : null}
              {by === "payment" && hasRates ? <td /> : null}
              <td>{fmt.money(totals.payments + totals.extra + charges(totals))}</td>
              <td>{fmt.money(totals.interest)}</td>
              <td>{fmt.money(totals.principal)}</td>
              {hasExtra ? <td>{fmt.money(totals.extra)}</td> : null}
              {hasCharges ? <td>{fmt.money(charges(totals))}</td> : null}
              <td />
              {by === "year" ? <td /> : null}
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
