"use client";
import { useMemo, useState } from "react";
import { t } from "@/i18n";
import { turning } from "@/lib/home";
import type { ScheduleRow } from "@/lib/loan/engine";
import type { Formatter } from "@/lib/loan/format";
import type { Resolved } from "@/lib/loan/scenario";
import { useLocale } from "@/use-locale";
import { Rich } from "../rich";

const paid = (row: ScheduleRow) => row.principal + row.interest + row.extra;

/** Every payment as one thin column: extra at the bottom, the repaid part above it, the interest on top. */
function layers(rows: readonly ScheduleRow[], most: number) {
  const width = 1000 / rows.length;
  const x = (index: number) => Math.round(index * width * 10) / 10;
  const y = (amount: number) => Math.round((1 - amount / most) * 10000) / 100;
  const between = (low: (row: ScheduleRow) => number, high: (row: ScheduleRow) => number) => {
    const upper = rows.map((row, index) => `${index ? "V" : "M0 "}${y(high(row))}H${x(index + 1)}`).join("");
    const lower = [...rows].reverse().map((row, index) => `V${y(low(row))}H${x(rows.length - 1 - index)}`);
    return `${upper}${lower.join("")}Z`;
  };
  return {
    extra: between(() => 0, (row) => row.extra),
    repaid: between((row) => row.extra, (row) => row.extra + row.principal),
    interest: between((row) => row.extra + row.principal, paid),
  };
}

function Bar({ title, row, most, fmt, chosen = false }: { title: string; row: ScheduleRow; most: number; fmt: Formatter; chosen?: boolean }) {
  const height = (amount: number) => ({ height: `${(amount / most) * 100}%` });
  return (
    <div className="bar" data-chosen={chosen ? "" : undefined}>
      <div className="bar-rock" aria-hidden="true">
        <span className="bar-interest" style={height(row.interest)} />
        <span className="bar-repaid" style={height(row.principal)} />
        <span className="bar-extra" style={height(row.extra)} />
      </div>
      <h3>{title}</h3>
      <p className="bar-date">{fmt.month(row.date)}</p>
      <dl>
        <div className="key-interest">
          <dt>Interest</dt>
          <dd>{fmt.money(row.interest)}</dd>
        </div>
        <div className="key-repaid">
          <dt>Repaid</dt>
          <dd>{fmt.money(row.principal)}</dd>
        </div>
        {row.extra > 0 ? (
          <div className="key-extra">
            <dt>Extra</dt>
            <dd>{fmt.money(row.extra)}</dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}

export function Inside({ resolved, fmt }: { resolved: Resolved; fmt: Formatter }) {
  useLocale();
  const { rows } = resolved.schedule;
  const last = rows.length - 1;
  const turn = turning(rows);
  const [picked, setPicked] = useState<number | null>(null);
  const at = Math.min(last, picked ?? (turn > 0 ? turn : Math.round(last / 2)));
  const most = useMemo(() => rows.reduce((top, row) => Math.max(top, paid(row)), 0), [rows]);
  const band = useMemo(() => layers(rows, most), [rows, most]);
  const share = (row: ScheduleRow) => fmt.percent((row.interest / paid(row)) * 100, 0);
  const row = rows[at];

  return (
    <section className="inside" id="features">
      <div className="inside-words">
        <h2>Look inside a payment</h2>
        <p>
          {resolved.schedule.totals.interest === 0 ? (
            t("This loan costs no interest. Every payment goes into the loan.")
          ) : turn > 0 ? (
            <Rich
              text={t("Of the first payment {first} is interest, of the last one {last}. From {date} on, more of each payment goes into the loan than to the bank.")}
              parts={{ first: <b>{share(rows[0])}</b>, last: <b>{share(rows[last])}</b>, date: <b>{fmt.month(rows[turn].date)}</b> }}
            />
          ) : (
            <Rich text={t("Of the first payment {first} is interest, of the last one {last}.")} parts={{ first: <b>{share(rows[0])}</b>, last: <b>{share(rows[last])}</b> }} />
          )}
        </p>
        <p className="inside-hint">Below, all payments stand side by side. Drag along them to take one out.</p>
      </div>
      <div className="bars">
        <Bar title={t("First payment")} row={rows[0]} most={most} fmt={fmt} />
        <Bar title={t("Payment {number}", { number: fmt.number(row.n) })} row={row} most={most} fmt={fmt} chosen />
        <Bar title={t("Last payment")} row={rows[last]} most={most} fmt={fmt} />
      </div>
      <div className="band">
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
          <path className="band-interest" d={band.interest} />
          <path className="band-repaid" d={band.repaid} />
          <path className="band-extra" d={band.extra} />
        </svg>
        <span className="band-cut" style={{ left: `${((at + 0.5) / rows.length) * 100}%` }} aria-hidden="true" />
        <input
          type="range"
          min={0}
          max={last}
          value={at}
          aria-label={t("Take out a payment")}
          aria-valuetext={t("Payment {number}, {date}: {interest} interest, {repaid} repaid", { number: row.n, date: fmt.month(row.date), interest: fmt.money(row.interest), repaid: fmt.money(row.principal + row.extra) })}
          onChange={(event) => setPicked(Number(event.target.value))}
        />
      </div>
    </section>
  );
}
