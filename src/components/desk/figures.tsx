"use client";
import { type ReactNode, useMemo, useState } from "react";
import { t } from "@/i18n";
import { layers, paidIn, pathSoFar, splitOf, splitYears } from "@/lib/bars";
import { type Formatter, paymentCount } from "@/lib/loan/format";
import { nearest, type Profile } from "@/lib/loan/mountain";
import type { Resolved } from "@/lib/loan/scenario";
import { sooner } from "@/lib/say";
import { arithmetic, leftOut, methodNotes, terms } from "@/lib/terms";
import { Choice } from "../fields";
import { shrinks } from "../outcome";

interface Part {
  label: string;
  amount: number;
  tone: "interest" | "repaid" | "extra" | "fee" | "tax" | "insurance" | "other";
}

/** A sum as one bar, and the same parts in words and figures below it. */
function Sum({ title, total, totalName, parts, fmt, children }: { title: string; total: number; totalName: string; parts: readonly Part[]; fmt: Formatter; children?: ReactNode }) {
  const there = parts.filter((part) => part.amount > 0);
  return (
    <section className="sum-of">
      <h3>{title}</h3>
      <div className="split" aria-hidden="true">
        {there.map((part) => (
          <span key={part.tone} className={`is-${part.tone}-part`} style={{ flexGrow: part.amount }} />
        ))}
      </div>
      <dl className="parts">
        {there.map((part) => (
          <div key={part.tone}>
            <dt>
              <span className={`swatch is-${part.tone}-part`} aria-hidden="true" />
              {part.label}
            </dt>
            <dd>{fmt.money(part.amount)}</dd>
          </div>
        ))}
        <div className="parts-sum">
          <dt>{totalName}</dt>
          <dd>{fmt.money(total)}</dd>
        </div>
      </dl>
      {children}
    </section>
  );
}

/** A figure with its name. Opened, it says what it means. */
function Fact({ name, value, more }: { name: string; value: string; more: string }) {
  return (
    <details className="fact">
      <summary>
        <span>{name}</span>
        <strong>{value}</strong>
      </summary>
      <p>{more}</p>
    </details>
  );
}

const explained = (term: string) => t(terms.find((one) => one.term === term)?.text ?? "");

function Years({ resolved, front, at, onDay, fmt }: { resolved: Resolved; front: Profile; at: number; onDay: (day: number) => void; fmt: Formatter }) {
  const { rows } = resolved.schedule;
  const [by, setBy] = useState<"year" | "payment">("year");
  const columns = useMemo(() => (by === "year" ? splitYears(rows) : rows.map(splitOf)), [by, rows]);
  const most = useMemo(() => columns.reduce((top, one) => Math.max(top, paidIn(one)), 0), [columns]);
  const band = useMemo(() => layers(columns, most, by === "year" ? 0.16 : 0), [columns, most, by]);
  const soFar = useMemo(() => pathSoFar(columns), [columns]);
  // The walker stands on a payment. The column it belongs to is the one that is read out.
  let chosen = columns.length - 1;
  while (chosen > 0 && columns[chosen].index > at) chosen--;
  const one = columns[chosen];
  const paid = columns.slice(0, chosen + 1).reduce((sum, column) => sum + column.interest, 0);
  const name = by === "year" ? one.label : fmt.date(one.label);
  const mark = { left: `${((chosen + 0.5) / columns.length) * 100}%` };
  const pick = (index: number) => {
    // The last payment of the column: that is where the year ends.
    const end = index + 1 < columns.length ? columns[index + 1].index : rows.length;
    onDay(front.days[end]);
  };
  return (
    <section className="years">
      <div className="years-head">
        <h3>{t("Where the money goes")}</h3>
        <Choice
          label={t("Group payments")}
          hideLabel
          value={by}
          onChange={setBy}
          options={[
            { value: "year", label: t("By year") },
            { value: "payment", label: t("By payment") },
          ]}
        />
      </div>
      <div className="years-charts">
        <div className="years-chart">
          <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
            <path className="band-interest" d={band.interest} />
            <path className="band-repaid" d={band.repaid} />
            <path className="band-extra" d={band.extra} />
          </svg>
          <span className="years-mark" style={mark} aria-hidden="true" />
          <input
            type="range"
            min={0}
            max={columns.length - 1}
            value={chosen}
            aria-label={by === "year" ? t("Year") : t("Payment")}
            aria-valuetext={t("{when}: {interest} interest, {repaid} repaid, {extra} extra", { when: name, interest: fmt.money(one.interest), repaid: fmt.money(one.repaid), extra: fmt.money(one.extra) })}
            onChange={(event) => pick(Number(event.target.value))}
          />
        </div>
        <div className="years-chart is-sofar" aria-hidden="true">
          <svg viewBox="0 0 1000 100" preserveAspectRatio="none">
            <path className="band-interest" d={soFar} />
          </svg>
          <span className="years-mark" style={mark} />
        </div>
        <div className="years-ends" aria-hidden="true">
          <span>{columns[0].label.slice(0, 4)}</span>
          <span>{columns[columns.length - 1].label.slice(0, 4)}</span>
        </div>
      </div>
      <dl className="years-read">
        <div>
          <dt>{by === "year" ? t("In {year}", { year: name }) : name}</dt>
          <dd>{fmt.money(paidIn(one))}</dd>
        </div>
        <div>
          <dt>
            <span className="swatch is-interest-part" aria-hidden="true" />
            {t("Interest")}
          </dt>
          <dd>{fmt.money(one.interest)}</dd>
        </div>
        <div>
          <dt>
            <span className="swatch is-repaid-part" aria-hidden="true" />
            {t("Repaid")}
          </dt>
          <dd>{fmt.money(one.repaid)}</dd>
        </div>
        {resolved.schedule.totals.extra > 0 ? (
          <div>
            <dt>
              <span className="swatch is-extra-part" aria-hidden="true" />
              {t("Extra")}
            </dt>
            <dd>{fmt.money(one.extra)}</dd>
          </div>
        ) : null}
        <div>
          <dt>{t("Interest paid so far")}</dt>
          <dd>{fmt.money(paid)}</dd>
        </div>
      </dl>
    </section>
  );
}

/** Everything a loan comes to, and what each figure means. */
export function Figures({ resolved, front, next, day, onDay, fmt }: { resolved: Resolved; front: Profile; next: string; day: number | null; onDay: (day: number) => void; fmt: Formatter }) {
  const { schedule, summary, spec, scenario } = resolved;
  const { rows } = schedule;
  // Until somebody walks along it is the first payment, on a running loan the next one.
  const at = Math.max(0, day === null ? rows.findIndex((row) => row.date === next) : nearest(front, day) - 1);
  const row = rows[at];
  const last = rows[rows.length - 1];
  const saved = shrinks(summary) ? summary.saved : null;
  const one = 10 ** resolved.digits;
  const changeNames = [t("Rate before"), t("Rate after"), t("Payment before"), t("Payment after"), t("First payment at the new rate")];
  return (
    <div className="figures">
      <div className="sums">
        <Sum
          title={t("Payment {number}, {date}", { number: fmt.number(row.n), date: fmt.month(row.date) })}
          total={row.payment + row.extra + row.fee + row.tax + row.insurance + row.other}
          totalName={t("Leaves your account")}
          fmt={fmt}
          parts={[
            { label: t("Interest"), amount: row.interest, tone: "interest" },
            { label: t("Repaid"), amount: row.principal, tone: "repaid" },
            { label: t("Extra"), amount: row.extra, tone: "extra" },
            { label: t("Fee"), amount: row.fee, tone: "fee" },
            { label: t("Property tax"), amount: row.tax, tone: "tax" },
            { label: t("Insurance"), amount: row.insurance, tone: "insurance" },
            { label: t("Other charges"), amount: row.other, tone: "other" },
          ]}
        >
          <p className="aside">{t("Walk along the mountain to look into another payment.")}</p>
        </Sum>
        <Sum
          title={t("The whole loan")}
          total={summary.totalCost}
          totalName={t("Total cost")}
          fmt={fmt}
          parts={[
            { label: t("Interest"), amount: summary.totalInterest, tone: "interest" },
            { label: t("The loan"), amount: summary.loanAmount, tone: "repaid" },
            { label: t("Fees"), amount: summary.totalFees, tone: "fee" },
          ]}
        >
          {summary.totalCharges > 0 ? <p className="aside">{t("Tax, insurance and other charges come to {amount} on top. They are no cost of the loan.", { amount: fmt.money(summary.totalCharges) })}</p> : null}
        </Sum>
      </div>
      <div className="facts">
        <Fact name={t("Payments")} value={summary.periods === summary.scheduledPeriods ? fmt.number(summary.periods) : t("{count} instead of {planned}", { count: fmt.number(summary.periods), planned: fmt.number(summary.scheduledPeriods) })} more={explained("Term")} />
        <Fact name={t("Last payment")} value={t("{amount} on {date}", { amount: fmt.money(last.payment + last.extra), date: fmt.date(last.date) })} more={t(methodNotes.find((note) => note.title === "Last payment")?.text ?? "")} />
        {saved ? <Fact name={t("Saved by extra payments")} value={saved.months > 0 ? t("{amount}, {time}", { amount: fmt.money(saved.interest), time: sooner(saved.months) }) : fmt.money(saved.interest)} more={t("{payments} fewer than without them. {explained}", { payments: paymentCount(saved.periods), explained: explained("Extra payment") })} /> : null}
        <Fact name={t("Interest for each {one} borrowed", { one: fmt.money(one) })} value={fmt.money(Math.round(summary.interestRatio * one))} more={t("Total interest divided by the amount borrowed.")} />
        {summary.principal !== summary.loanAmount ? <Fact name={t("Loan with the fees added")} value={fmt.money(summary.principal)} more={explained("Fees at the start")} /> : null}
        {summary.effective ? (
          <Fact name={t("Effective annual cost (estimate)")} value={fmt.percent(summary.effective.effective)} more={t("{explained} Without compounding it is {nominal}.", { explained: explained("Effective annual cost"), nominal: fmt.percent(summary.effective.nominal) })} />
        ) : null}
      </div>
      <Years resolved={resolved} front={front} at={at} onDay={onDay} fmt={fmt} />
      {schedule.rateEvents.length ? (
        <section>
          <h3>{t("What each rate change does")}</h3>
          <div className="wide-table in-blocks" role="region" tabIndex={0} aria-label={t("What each rate change does")}>
            <table role="table">
              <thead role="rowgroup">
                <tr role="row">
                  {[t("From"), ...changeNames].map((name) => (
                    <th key={name} role="columnheader" scope="col">
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody role="rowgroup">
                {schedule.rateEvents.map((event) => (
                  <tr key={event.period} role="row">
                    <th role="rowheader" scope="row">
                      {fmt.date(event.effective)}
                    </th>
                    {[fmt.percent(event.fromRate), fmt.percent(event.toRate), fmt.money(event.fromPayment), fmt.money(event.toPayment), fmt.date(event.paymentDate)].map((value, index) => (
                      <td key={changeNames[index]} role="cell" data-name={changeNames[index]}>
                        {value}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
      <section className="words">
        <details>
          <summary>{t("What the words mean")}</summary>
          <dl>
            {terms.map((one) => (
              <div key={one.term}>
                <dt>{t(one.term)}</dt>
                <dd>{t(one.text)}</dd>
              </div>
            ))}
          </dl>
        </details>
        <details>
          <summary>{t("How it is worked out")}</summary>
          <dl>
            {methodNotes.map((note) => (
              <div key={note.title}>
                <dt>{t(note.title)}</dt>
                <dd>{t(note.text)}</dd>
              </div>
            ))}
          </dl>
        </details>
        <p className="aside">
          {spec.keepPayment && scenario.rateChanges.length ? `${t("When the rate changes, the payment stays and the end moves.")} ` : null}
          {t(arithmetic)} {t(leftOut)}
        </p>
      </section>
    </div>
  );
}
