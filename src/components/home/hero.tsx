"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { t } from "@/i18n";
import { useCommands } from "@/kit";
import { linkTo } from "@/lib/desk";
import { type Basics, loanFrom, reach, work } from "@/lib/home";
import { extraToFinishBy } from "@/lib/loan/aim";
import type { Formatter } from "@/lib/loan/format";
import { fromMinor } from "@/lib/loan/money";
import { profileOf } from "@/lib/loan/mountain";
import { noteText } from "@/lib/say";
import { useLocale } from "@/use-locale";
import { NumberField, Wedge } from "../fields";
import { Landscape } from "../landscape";
import { Rich } from "../rich";

export function Hero({ basics, onChange, fmt }: { basics: Basics; onChange: (patch: Partial<Basics>) => void; fmt: Formatter }) {
  useLocale();
  const loan = useMemo(() => loanFrom(basics), [basics]);
  const { summary, schedule, base, spec, notes } = useMemo(() => work(loan, fmt.digits), [loan, fmt.digits]);
  const front = useMemo(() => profileOf(schedule, summary.principal, loan.startDate), [schedule, summary.principal, loan.startDate]);
  const behind = useMemo(() => (summary.saved && summary.saved.interest > 0 ? profileOf(base, summary.principal, loan.startDate) : null), [summary, base, loan.startDate]);
  const [day, setDay] = useState(() => front.days[Math.round((front.days.length - 1) * 0.3)]);
  const slider = reach(fromMinor(base.rows[0].payment, fmt.digits));
  const link = linkTo("", { loans: [loan], currency: fmt.currency, format: "auto" });
  const saved = summary.saved;
  const saves = saved !== null && saved.interest > 0;

  const aim = (date: string) => {
    const found = extraToFinishBy({ ...spec, extraPerPeriod: 0 }, date);
    onChange({ extra: fromMinor(found.ok ? found.extra : spec.principal, fmt.digits) });
  };
  useCommands([{ id: "open-loan", title: t("Open this loan in the calculator"), also: "calculator mortgage", run: () => window.location.assign(link) }]);

  const end = <b>{fmt.month(summary.payoffDate)}</b>;
  const extra = fmt.field(basics.extra);
  return (
    <section className="hero">
      <div className="hero-words">
        <h1>Your loan is a mountain. Make it smaller.</h1>
        <p className="hero-result">
          {saves ? (
            <Rich text={t("Done in {end} instead of {old}, with {saved} less interest.")} parts={{ end, old: fmt.month(saved.basePayoffDate), saved: <b className="is-saved">{fmt.moneyRounded(saved.interest)}</b> }} />
          ) : (
            <Rich text={t("Done in {end}. The interest alone comes to {interest}.")} parts={{ end, interest: <b className="is-interest">{fmt.moneyRounded(summary.totalInterest)}</b> }} />
          )}
        </p>
        {notes.map((note) => (
          <p key={note.kind} className="hero-note">
            {noteText(note, fmt)}
          </p>
        ))}
      </div>
      <Landscape
        className="hero-land"
        front={front}
        behind={behind}
        frequency="monthly"
        fmt={fmt}
        day={day}
        onDay={setDay}
        saved={saves ? { months: saved.months, interest: fmt.moneyRounded(saved.interest) } : null}
        finish={{
          label: t("End of the loan"),
          count: schedule.rows.length,
          most: base.rows.length,
          onPick: aim,
          onStep: (by) => {
            const wanted = Math.min(base.rows.length, Math.max(1, schedule.rows.length + by));
            aim(base.rows[wanted - 1].date);
          },
        }}
      />
      <div className="hero-ground">
        <div className="hero-extra">
          <span className="hero-extra-name" id="extra-name">
            A little extra each month
          </span>
          <Wedge
            label={t("A little extra each month")}
            value={basics.extra}
            max={slider.max}
            step={slider.step}
            onChange={(value) => onChange({ extra: value })}
            says={saves ? t("{amount}: done in {end}, {saved} less interest", { amount: extra, end: fmt.month(summary.payoffDate), saved: fmt.moneyRounded(saved.interest) }) : extra}
          />
          <NumberField name={<span className="sr-only">A little extra each month</span>} label={t("A little extra each month")} value={basics.extra} onChange={(value) => onChange({ extra: value })} fmt={fmt} kind="money" max={1e9} step={slider.step} optional />
        </div>
        <div className="hero-loan">
          <NumberField label={t("Loan")} name="Loan" value={basics.amount} onChange={(amount) => onChange({ amount })} fmt={fmt} kind="money" min={1} max={1e11} />
          <NumberField label={t("Interest rate")} name="Interest rate" value={basics.rate} onChange={(rate) => onChange({ rate })} fmt={fmt} kind="percent" max={100} unit="%" />
          <NumberField label={t("Years")} name="Years" value={basics.years} onChange={(years) => onChange({ years })} fmt={fmt} kind="count" min={0.5} max={60} />
        </div>
        <Link className="button" href={link}>
          Open this loan in the calculator
        </Link>
      </div>
    </section>
  );
}
