"use client";
import { useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { t } from "@/i18n";
import { rollupByYear } from "@/lib/loan/engine";
import { factsOf } from "@/lib/loan/facts";
import type { Formatter } from "@/lib/loan/format";
import { profileOf } from "@/lib/loan/mountain";
import type { Resolved } from "@/lib/loan/scenario";
import { each, laterPayments, nameOf, noteText } from "@/lib/say";
import { siteConfig } from "@/lib/site";
import { arithmetic, leftOut } from "@/lib/terms";
import { Drawing, frameOf, Rock } from "../landscape";
import { Outcome, shrinks } from "../outcome";

/** What goes to paper. It is only made while the page is being printed, also with the browser's own command. */
export function Report({ resolved, fmt }: { resolved: Resolved; fmt: Formatter }) {
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    // The browser takes its picture of the page right after this event.
    const before = () => flushSync(() => setPrinting(true));
    const after = () => setPrinting(false);
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);
  return printing ? <Paper resolved={resolved} fmt={fmt} /> : null;
}

function Paper({ resolved, fmt }: { resolved: Resolved; fmt: Formatter }) {
  const { schedule, base, summary, scenario, notes } = resolved;
  const front = useMemo(() => profileOf(schedule, summary.principal, scenario.startDate), [schedule, summary.principal, scenario.startDate]);
  const behind = useMemo(() => (shrinks(summary) ? profileOf(base, summary.principal, scenario.startDate) : null), [base, summary, scenario.startDate]);
  const frame = frameOf(behind ? [front, behind] : [front]);
  const { totals } = schedule;
  const charges = (row: { fee: number; tax: number; insurance: number; other: number }) => row.fee + row.tax + row.insurance + row.other;
  const hasExtra = totals.extra > 0;
  const hasCharges = charges(totals) > 0;
  const head = (first: string) => (
    <thead>
      <tr>
        <th scope="col">{first}</th>
        <th scope="col">{t("Paid")}</th>
        <th scope="col">{t("Interest")}</th>
        <th scope="col">{t("Repaid")}</th>
        {hasExtra ? <th scope="col">{t("Extra")}</th> : null}
        {hasCharges ? <th scope="col">{t("Charges")}</th> : null}
        <th scope="col">{t("Still owed")}</th>
      </tr>
    </thead>
  );
  return (
    <article className="report">
      <header>
        <h2 data-user-content={scenario.name ? "" : undefined}>{nameOf(scenario)}</h2>
        <p className="report-head">{each(fmt.money(summary.payment), resolved)}</p>
        <p>
          {laterPayments(resolved, fmt)} <Outcome summary={summary} fmt={fmt} />
        </p>
        {notes.map((note, index) => (
          <p key={`${note.kind}${index}`}>{noteText(note, fmt)}</p>
        ))}
      </header>
      <div className="report-land">
        <Drawing label={t("The loan")}>
          {behind ? <Rock profile={behind} frame={frame} frequency={scenario.frequency} tone="far" /> : null}
          <Rock profile={front} frame={frame} frequency={scenario.frequency} tone="near" cap />
        </Drawing>
      </div>
      <p className="report-ends">
        <span>{fmt.month(front.start)}</span>
        <span>{fmt.month((behind ?? front).end)}</span>
      </p>
      <table className="report-facts">
        <tbody>
          {factsOf(resolved)
            .slice(1)
            .map((fact, index) => (
              <tr key={`${fact.label}${index}`}>
                <th scope="row">{fact.label}</th>
                <td>{fact.minor !== undefined ? fmt.money(fact.minor) : fact.rate !== undefined ? fmt.number(fact.rate, 4) : fact.date !== undefined ? fmt.date(fact.date) : fact.text}</td>
              </tr>
            ))}
        </tbody>
      </table>
      <h3>{t("By year")}</h3>
      <table>
        {head(t("Year"))}
        <tbody>
          {rollupByYear(schedule.rows).map((year) => (
            <tr key={year.year}>
              <th scope="row">{year.year}</th>
              <td>{fmt.money(year.payments + year.extra + charges(year))}</td>
              <td>{fmt.money(year.interest)}</td>
              <td>{fmt.money(year.principal)}</td>
              {hasExtra ? <td>{fmt.money(year.extra)}</td> : null}
              {hasCharges ? <td>{fmt.money(charges(year))}</td> : null}
              <td>{fmt.money(year.balance)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>{t("Every payment")}</h3>
      <table>
        {head(t("Date"))}
        <tbody>
          {schedule.rows.map((row) => (
            <tr key={row.n}>
              <th scope="row">{fmt.date(row.date)}</th>
              <td>{fmt.money(row.payment + row.extra + charges(row))}</td>
              <td>{fmt.money(row.interest)}</td>
              <td>{fmt.money(row.principal)}</td>
              {hasExtra ? <td>{fmt.money(row.extra)}</td> : null}
              {hasCharges ? <td>{fmt.money(charges(row))}</td> : null}
              <td>{fmt.money(row.balance)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <footer className="report-end">
        <p>
          {t(arithmetic)} {t(leftOut)}
        </p>
        <p translate="no">
          {siteConfig.name}, {siteConfig.url.replace(/^https?:\/\//, "")}
        </p>
      </footer>
    </article>
  );
}
