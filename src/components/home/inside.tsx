"use client";
import { useMemo, useState } from "react";
import { t } from "@/i18n";
import { layers, paidIn, splitOf } from "@/lib/bars";
import { longerThan, turning } from "@/lib/home";
import type { ScheduleRow } from "@/lib/loan/engine";
import type { Formatter } from "@/lib/loan/format";
import type { Resolved } from "@/lib/loan/scenario";
import { useLocale } from "@/use-locale";
import { Rich } from "../rich";

function Bar({ title, row, most, fmt, money, chosen = false }: { title: string; row: ScheduleRow; most: number; fmt: Formatter; money: Formatter["money"]; chosen?: boolean }) {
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
          <dd>{money(row.interest)}</dd>
        </div>
        <div className="key-repaid">
          <dt>Repaid</dt>
          <dd>{money(row.principal)}</dd>
        </div>
        {row.extra > 0 ? (
          <div className="key-extra">
            <dt>Extra</dt>
            <dd>{money(row.extra)}</dd>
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
  const columns = useMemo(() => rows.map(splitOf), [rows]);
  const most = useMemo(() => columns.reduce((top, one) => Math.max(top, paidIn(one)), 0), [columns]);
  const band = useMemo(() => layers(columns, most), [columns, most]);
  // The last payment often holds less than one percent of interest, and that is not the same as none.
  const share = (row: ScheduleRow) => {
    const part = (row.interest / paidIn(splitOf(row, 0))) * 100;
    return fmt.percent(part, part > 0 && part < 1 ? 1 : 0);
  };
  const row = rows[at];
  // Three columns have no room for the cents of millions. They are in the table below.
  const money = longerThan(10, fmt.money(most)) ? fmt.moneyRounded : fmt.money;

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
        <Bar title={t("First payment")} row={rows[0]} most={most} fmt={fmt} money={money} />
        <Bar title={t("Payment {number}", { number: fmt.number(row.n) })} row={row} most={most} fmt={fmt} money={money} chosen />
        <Bar title={t("Last payment")} row={rows[last]} most={most} fmt={fmt} money={money} />
      </div>
      <div className="band">
        <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
          <path className="band-interest" d={band.interest} />
          <path className="band-repaid" d={band.repaid} />
          <path className="band-extra" d={band.extra} />
        </svg>
        <span className="band-cut" style={{ left: `clamp(2px, ${((at + 0.5) / rows.length) * 100}%, 100% - 2px)` }} aria-hidden="true" />
        <input
          type="range"
          min={0}
          max={last}
          value={at}
          aria-label={t("Take out a payment")}
          aria-valuetext={t("Payment {number}, {date}: {interest} interest, {repaid} repaid", { number: row.n, date: fmt.month(row.date), interest: money(row.interest), repaid: money(row.principal + row.extra) })}
          onChange={(event) => setPicked(Number(event.target.value))}
        />
      </div>
    </section>
  );
}
