"use client";
import { type ReactNode, useMemo } from "react";
import { plural, t } from "@/i18n";
import { LETTERS, type Plans } from "@/lib/desk";
import { extraToFinishBy, whatPays } from "@/lib/loan/aim";
import { addMonths, PERIODS_PER_YEAR } from "@/lib/loan/dates";
import type { ScheduleRow } from "@/lib/loan/engine";
import { newExtra, specWith } from "@/lib/loan/extra";
import { describePeriods, type Formatter } from "@/lib/loan/format";
import { fromMinor, toMinor } from "@/lib/loan/money";
import { type Refinance, refinance } from "@/lib/loan/refinance";
import { type Rise, rateOn, rise } from "@/lib/loan/rise";
import { MAX_SCENARIOS, MAX_TERM_YEARS, newId, type Resolved, type Scenario } from "@/lib/loan/scenario";
import { type Effect, sensitivity } from "@/lib/loan/sensitivity";
import { around, often } from "@/lib/say";
import { Choice, DateInText, NumberField, NumberInText, SelectInText } from "../fields";
import { once } from "../once";
import { Rich } from "../rich";
import { Signed } from "../signed";
import type { DeskState } from "./use-desk";

interface ToolProps {
  state: DeskState;
  resolved: Resolved;
  fmt: Formatter;
}

/** A line of an answer with the button that takes it over into the loan. */
function Offer({ children, action, onTake }: { children: ReactNode; action?: string; onTake?: () => void }) {
  return (
    <li>
      <p>{children}</p>
      {action ? (
        <button type="button" className="quiet is-take" onClick={onTake}>
          {action}
        </button>
      ) : null}
    </li>
  );
}

/* ---------- Pay extra ---------- */

/** Free of it five years earlier, or in half the time that is left of a short loan. */
const earlier = ({ schedule, scenario }: Resolved, from: string): string => {
  const left = schedule.rows.filter((row) => row.date >= from).length;
  const months = Math.round((left * 12) / PERIODS_PER_YEAR[scenario.frequency]);
  return addMonths(schedule.rows[schedule.rows.length - 1].date, -Math.max(1, Math.min(60, Math.round(months / 2))));
};

/** The largest regular payment of these. The last one of a loan is whatever is left, and does not count. */
const highest = (rows: readonly ScheduleRow[]): number => (rows.length > 1 ? rows.slice(0, -1) : rows).reduce((most, row) => Math.max(most, row.payment), 0);

export function PayExtra({ state, resolved, next, fmt }: ToolProps & { next: string }) {
  const { desk, plan, edit, undoable } = state;
  const { scenario, summary, schedule, base } = resolved;
  // Everything here asks for another extra. On a running loan it can only begin with the next payment.
  const spec = useMemo(() => specWith(resolved, newExtra(scenario, 0, next)), [resolved, scenario, next]);
  const from = spec.extraFrom && spec.extraFrom > base.rows[0].date ? spec.extraFrom : "";
  const by = desk.plans.by || earlier(resolved, from);
  const aim = useMemo(() => extraToFinishBy(spec, by), [spec, by]);
  const coming = useMemo(() => base.rows.filter((row) => row.date >= from), [base, from]);
  // What somebody can pay has to be enough for every regular payment still to come.
  const regular = highest(coming.length ? coming : base.rows);
  const grows = coming.length > 0 && regular > coming[0].payment;
  // A tenth more than that, as a round number, until somebody says what they can pay.
  const pay = desk.plans.pay ?? fromMinor(Math.ceil((regular * 1.1) / 10 ** (fmt.digits + 1)) * 10 ** (fmt.digits + 1), fmt.digits);
  const can = useMemo(() => whatPays(spec, toMinor(pay, fmt.digits), regular, MAX_TERM_YEARS * PERIODS_PER_YEAR[spec.frequency]), [spec, pay, regular, fmt.digits]);
  const time = (count: number) => describePeriods(count, scenario.frequency);
  const less = (interest: number) => base.totals.interest - interest;
  const last = schedule.rows[schedule.rows.length - 1].date;
  /** Takes the extra over, unless it is the one the loan has already. */
  const take = (extra: number) => {
    const patch = newExtra(scenario, fromMinor(extra, fmt.digits), next);
    if (!("extraFrom" in patch) && toMinor(scenario.extraPeriod, fmt.digits) === extra) return {};
    return {
      action: t("Pay this extra"),
      onTake: () => {
        edit(patch, "take");
        undoable(t("The extra payment is in the loan"));
      },
    };
  };

  return (
    <div className="aims">
      <section>
        <p className="sentence">
          <Rich text={t("I want to be free of it by {date}.")} parts={{ date: <DateInText label={t("Free of it by")} value={by} onChange={(date) => plan({ by: date })} /> }} />
        </p>
        <ul className="offers">
          {!aim.ok ? (
            <Offer action={t("Take this day")} onTake={() => plan({ by: aim.earliest })}>
              {t("That is too soon. The first day that can be reached is {date}, by paying off everything at once.", { date: fmt.date(aim.earliest) })}
            </Offer>
          ) : aim.extra === 0 ? (
            <Offer>{summary.saved && scenario.extraPeriod > 0 ? t("That needs no regular extra: without it the loan ends on {date}.", { date: fmt.date(aim.schedule.rows[aim.schedule.rows.length - 1].date) }) : t("The loan is over by then anyway, on {date}.", { date: fmt.date(last) })}</Offer>
          ) : (
            <Offer {...take(aim.extra)}>
              <Rich text={from ? t("That takes {amount} extra with each payment from {start} on.") : t("That takes {amount} extra with each payment.")} parts={{ amount: <b>{fmt.money(aim.extra)}</b>, start: from ? fmt.date(from) : "" }} />{" "}
              {t("The last payment is then on {date}, and there is {interest} less interest than without extras.", { date: fmt.date(aim.schedule.rows[aim.schedule.rows.length - 1].date), interest: fmt.money(less(aim.schedule.totals.interest)) })}
            </Offer>
          )}
        </ul>
      </section>
      <section>
        <p className="sentence">
          <Rich
            text={t("I can pay {amount} {often}.")}
            parts={{
              amount: <NumberInText label={t("What I can pay")} value={pay} onChange={(value) => plan({ pay: value })} fmt={fmt} kind="money" min={fromMinor(1, fmt.digits)} />,
              often: often().find((one) => one.value === scenario.frequency)?.label,
            }}
          />
        </p>
        <ul className="offers">
          {can.schedule && can.extra > 0 ? (
            <Offer {...take(can.extra)}>
              {grows ? `${t("The payment of this loan goes up to {payment}.", { payment: fmt.money(regular) })} ` : null}
              <Rich
                text={from ? t("From {start} on {extra} of it is extra: done in {end}, with {saved} less interest than without extras.") : t("On this loan {extra} of it is extra: done in {end}, with {saved} less interest than without extras.")}
                parts={{ start: from ? fmt.date(from) : "", extra: <b>{fmt.money(can.extra)}</b>, end: <b>{fmt.month(can.schedule.rows[can.schedule.rows.length - 1].date)}</b>, saved: fmt.money(less(can.schedule.totals.interest)) }}
              />
            </Offer>
          ) : (
            <Offer>
              {can.extra === 0
                ? t("That is exactly the payment of this loan. Nothing is left for an extra.")
                : grows
                  ? t("The payment of this loan goes up to {payment}, so nothing is left for an extra.", { payment: fmt.money(regular) })
                  : t("The payment of this loan is {payment}, so nothing is left for an extra.", { payment: fmt.money(regular) })}
            </Offer>
          )}
          {can.periods === null ? (
            <Offer>{t("As the regular payment it never repays this loan: it does not cover the interest.")}</Offer>
          ) : (
            <Offer
              action={t("Work out the time")}
              onTake={() => {
                edit({ solve: "term", targetPayment: pay }, "take");
                undoable(t("The time is worked out for this payment"));
              }}
            >
              <Rich text={t("As the regular payment it repays the same amount in {time}.")} parts={{ time: <b>{time(can.periods)}</b> }} />
            </Offer>
          )}
          <Offer
            action={t("Work out the amount")}
            onTake={() => {
              edit({ solve: "amount", targetPayment: pay }, "take");
              undoable(t("The amount is worked out for this payment"));
            }}
          >
            <Rich text={t("Over {time} it repays a loan of {amount}.")} parts={{ time: time(spec.periods), amount: <b>{fmt.money(can.amount)}</b> }} />
          </Offer>
        </ul>
      </section>
    </div>
  );
}

/* ---------- If rates rise ---------- */

const POINTS = [3, 2, 1] as const;

/** A quarter of the way along, or a year from today where the loan is running. */
export function riseDay(plans: Plans, resolved: Resolved, today: string): string {
  if (plans.riseFrom) return plans.riseFrom;
  const { rows } = resolved.schedule;
  const quarter = rows[Math.floor((rows.length - 1) / 4)].date;
  const soon = today && today > resolved.scenario.startDate ? addMonths(today, 12) : "";
  return soon > quarter && soon < rows[Math.max(0, rows.length - 2)].date ? soon : quarter;
}

export const risesOf = (plans: Plans, resolved: Resolved, today: string): Rise[] => POINTS.flatMap((points) => rise(resolved.spec, resolved.schedule, riseDay(plans, resolved, today), points, plans.riseKeeps === "payment") ?? []);

export function Rates({ state, resolved, rises, today, fmt }: ToolProps & { rises: readonly Rise[]; today: string }) {
  const { desk, plan } = state;
  const { schedule, spec, summary } = resolved;
  const from = riseDay(desk.plans, resolved, today);
  const last = (one: Rise["schedule"]) => one.rows[one.rows.length - 1].date;
  const now = rises.length ? rises[0].payment - rises[0].more : 0;
  // The lowest rate at which the kept payment is too small. The interest has to be paid all the same.
  const short = desk.plans.riseKeeps === "payment" ? rises.findLast((one) => one.payment > now) : undefined;
  const names = [t("Payment"), t("More each time"), t("Last payment"), t("More interest")];
  const cells = (texts: readonly string[]) =>
    texts.map((text, index) => (
      <td key={names[index]} role="cell" data-name={names[index]}>
        {text}
      </td>
    ));
  return (
    <div className="rates">
      <p className="sentence">
        <Rich
          text={t("What if the rate goes up on {date} and {what} stays the same?")}
          parts={{
            date: <DateInText label={t("Day on which the rate goes up")} value={from} onChange={(date) => plan({ riseFrom: date })} />,
            what: (
              <SelectInText
                label={t("What stays the same")}
                value={desk.plans.riseKeeps}
                onChange={(riseKeeps) => plan({ riseKeeps })}
                options={[
                  { value: "end", label: t("the planned end") },
                  { value: "payment", label: t("the payment") },
                ]}
              />
            ),
          }}
        />
      </p>
      {rises.length ? (
        <div className="wide-table in-blocks" role="region" tabIndex={0} aria-label={t("What a higher rate from {date} on would mean", { date: fmt.month(from) })}>
          <table role="table">
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader" scope="col">
                  {t("Interest rate")}
                </th>
                {names.map((name) => (
                  <th key={name} role="columnheader" scope="col">
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody role="rowgroup">
              <tr role="row">
                <th role="rowheader" scope="row">
                  <span className="swatch is-repaid-part" aria-hidden="true" />
                  {t("{rate} as now", { rate: fmt.percent(rateOn(spec, from)) })}
                </th>
                {cells([fmt.money(now), "", fmt.monthYear(last(schedule)), ""])}
              </tr>
              {[...rises].reverse().map((one) => (
                <tr key={one.points} role="row">
                  <th role="rowheader" scope="row">
                    <span className={`swatch rise-${one.points}`} aria-hidden="true" />
                    {fmt.percent(one.rate)} <small>{plural(one.points, "+{count} point", "+{count} points")}</small>
                  </th>
                  {cells([
                    fmt.money(one.payment),
                    one.more === 0 ? t("Nothing") : fmt.money(one.more),
                    one.schedule.neverEnds ? t("Never") : fmt.monthYear(last(one.schedule)),
                    one.schedule.neverEnds ? t("Without end") : fmt.money(one.moreInterest),
                  ])}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>{t("The loan is over by then, so a new rate finds nothing to work on.")}</p>
      )}
      {short ? <p>{t("At {rate} or more, {payment} does not cover the interest. The interest itself then counts as the payment.", { rate: fmt.percent(short.rate), payment: fmt.money(now) })}</p> : null}
      {summary.saved ? <p>{t("Your extra payments go on as they are. That is why the loan ends before its planned end.")}</p> : null}
      <p className="aside">{t("This is tried out only. To make it part of the loan, add a rate change to it.")}</p>
    </div>
  );
}

/* ---------- Refinance ---------- */

interface Swap {
  from: string;
  rate: number;
  years: number | null;
}

export function swapOf(plans: Plans, resolved: Resolved, today: string): Swap {
  const { rows } = resolved.schedule;
  const early = rows[Math.min(rows.length - 1, Math.floor((rows.length - 1) / 6))].date;
  const from = plans.swapFrom || (today > early && today < rows[rows.length - 1].date ? today : early);
  const now = rateOn(resolved.spec, from);
  return { from, rate: plans.swapRate ?? Math.max(0, Math.round((now - 1) * 1000) / 1000), years: plans.swapYears };
}

export function refinanceOf(plans: Plans, resolved: Resolved, today: string): Refinance | null {
  const { from, rate, years } = swapOf(plans, resolved, today);
  const periods = years === null ? null : Math.max(1, Math.round(years * PERIODS_PER_YEAR[resolved.spec.frequency]));
  return refinance(resolved.spec, resolved.schedule, { from, rate, periods, costs: toMinor(plans.swapCosts, resolved.digits), addCosts: plans.swapAdds });
}

/** The new loan as one of the desk's own, if its length can be said in years and months. */
function loanOfSwap(found: Refinance, resolved: Resolved, plans: Plans, slot: number): Scenario | null {
  const { scenario, digits } = resolved;
  const months = (found.spec.periods * 12) / PERIODS_PER_YEAR[scenario.frequency];
  if (!Number.isInteger(months)) return null;
  return {
    ...scenario,
    id: newId(),
    name: "",
    slot,
    solve: "payment",
    amountMode: "loan",
    amount: fromMinor(found.owed, digits),
    upfrontFee: plans.swapCosts,
    financeFee: plans.swapAdds,
    rate: found.spec.annualRate,
    termYears: Math.floor(months / 12),
    termMonths: months % 12,
    startDate: found.date,
    // The extras go on. The one of the day of the switch counts from the first payment of the new loan.
    ...(scenario.extraFrom > found.date ? { extraEarlier: scenario.extraEarlier.map((one) => ({ ...one, id: newId() })) } : { extraFrom: "", extraEarlier: [] }),
    type: "standard",
    lumps: scenario.lumps.filter((lump) => lump.date > found.date).map((lump) => ({ ...lump, id: newId() })),
    rateChanges: [],
    onRateChange: "payment",
  };
}

export function Refinancing({ state, resolved, found, today, fmt }: ToolProps & { found: Refinance | null; today: string }) {
  const { desk, plan, change, undoable } = state;
  const { plans } = desk;
  const { from, rate, years } = swapOf(plans, resolved, today);
  const { rows } = resolved.schedule;
  const count = years ?? Math.max(1, Math.round((resolved.spec.periods - (found?.made ?? 0)) / PERIODS_PER_YEAR[resolved.spec.frequency]));
  const [before, after] = around(plural(count, "{count} year", "{count} years"), count);
  const parts = {
    date: <DateInText label={t("Day of the switch")} value={from} onChange={(date) => plan({ swapFrom: date })} />,
    rate: <NumberInText label={t("Rate of the new loan")} value={rate} onChange={(swapRate) => plan({ swapRate })} fmt={fmt} kind="percent" max={100} unit="%" />,
    length: (
      <SelectInText
        label={t("Length of the new loan")}
        value={years === null ? "same" : "own"}
        onChange={(how) => plan({ swapYears: how === "same" ? null : count })}
        options={[
          { value: "same", label: t("to the planned end") },
          { value: "own", label: t("for its own time") },
        ]}
      />
    ),
  };
  const slot = ["A", "B", "C", "D"].findIndex((_, index) => !desk.loans.some((loan) => !loan.name && loan.slot === index));
  const beside = found ? loanOfSwap(found, resolved, plans, Math.max(0, slot)) : null;
  const full = desk.loans.length >= MAX_SCENARIOS;
  const last = (schedule: Refinance["next"]) => schedule.rows[schedule.rows.length - 1].date;
  const spent = (list: typeof rows) => list.reduce((sum, row) => sum + row.interest + row.fee, 0);

  return (
    <div className="swap">
      <div className="swap-in">
        <p className="sentence">
          <Rich text={t("On {date} a new loan at {rate} takes over what is left. It runs {length}.")} parts={parts} />
          {years === null ? null : (
            <>
              {" "}
              {before}
              <NumberInText label={t("Years of the new loan")} value={count} onChange={(swapYears) => plan({ swapYears })} fmt={fmt} kind="count" min={1} max={MAX_TERM_YEARS} whole />
              {after}
            </>
          )}
        </p>
        <div className="row">
          <NumberField label={t("What the switch costs")} value={plans.swapCosts} onChange={(swapCosts) => plan({ swapCosts })} fmt={fmt} kind="money" optional describedBy="swap-costs" />
          <Choice
            label={t("The costs are")}
            value={plans.swapAdds ? "loan" : "day"}
            onChange={(how) => plan({ swapAdds: how === "loan" })}
            options={[
              { value: "day", label: t("Paid on the day") },
              { value: "loan", label: t("Added to the loan") },
            ]}
          />
        </div>
        <p className="aside" id="swap-costs">
          {t("The charge for leaving the old loan early and the fees of the new one.")}
        </p>
      </div>
      {found ? (
        <div className="swap-out">
          <p className="verdict">
            {found.pays === null
              ? t("The switch never pays for itself.")
              : found.pays.count === 0
                ? t("Without any costs the new loan is ahead from the first payment on.")
                : t("The switch has paid for itself after {time}, on {date}.", { time: describePeriods(found.pays.count, resolved.scenario.frequency), date: fmt.date(found.pays.date) })}{" "}
            {found.until ? t("From {date} on it is behind again, because it runs longer.", { date: fmt.month(found.until.date) }) : null}
          </p>
          <p>
            <Rich
              text={found.saves >= 0 ? t("Over the whole time it comes to {amount} less in interest, fees and costs.") : t("Over the whole time it comes to {amount} more in interest, fees and costs.")}
              parts={{ amount: <b className={found.saves >= 0 ? "is-saved" : "is-interest"}>{fmt.money(Math.abs(found.saves))}</b> }}
            />
          </p>
          <div className="wide-table" role="region" tabIndex={0} aria-label={t("The old loan and the new one")}>
            <table>
              <thead>
                <tr>
                  <th scope="col">{t("From {date} on", { date: fmt.date(found.date) })}</th>
                  <th scope="col">{t("Old loan")}</th>
                  <th scope="col">{t("New loan")}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">{t("Still owed")}</th>
                  <td>{fmt.money(found.owed)}</td>
                  <td>{fmt.money(found.spec.principal)}</td>
                </tr>
                <tr>
                  <th scope="row">{t("Payment")}</th>
                  <td>{fmt.money(found.oldPayment)}</td>
                  <td>{fmt.money(found.newPayment)}</td>
                </tr>
                <tr>
                  <th scope="row">{t("Last payment")}</th>
                  <td>{fmt.date(rows[rows.length - 1].date)}</td>
                  <td>{fmt.date(last(found.next))}</td>
                </tr>
                <tr>
                  <th scope="row">{t("Interest and fees still to come")}</th>
                  <td>{fmt.money(spent(rows.slice(found.made)))}</td>
                  <td>{fmt.money(spent(found.next.rows))}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <button
            type="button"
            className="quiet is-take"
            disabled={!beside || full}
            aria-describedby={!beside || full ? "swap-beside" : undefined}
            onClick={once(() => {
              if (!beside) return;
              change((now) => ({ ...now, loans: [...now.loans, beside] }));
              undoable(t("The new loan stands beside this one as Loan {letter}", { letter: LETTERS[beside.slot] }));
            })}
          >
            {t("Put the new loan beside this one")}
          </button>
          {full ? <p className="aside" id="swap-beside">{t("There are four loans on the desk already. Remove one to make room.")}</p> : beside ? null : <p className="aside" id="swap-beside">{t("What is left is no whole number of months. Choose its own time in years to put it beside this one.")}</p>}
        </div>
      ) : (
        <p className="swap-out">{t("The loan is over by then, so there is nothing left to take over.")}</p>
      )}
    </div>
  );
}

/* ---------- What counts ---------- */

/** What was moved, and by how much, in words: "1 point less". */
function stepOf(effect: Effect, up: boolean, fmt: Formatter): string {
  const { step } = effect;
  switch (effect.lever) {
    case "rate":
      return up ? plural(step, "{count} point more", "{count} points more") : plural(step, "{count} point less", "{count} points less");
    case "term":
      return up ? plural(step, "{count} year longer", "{count} years longer") : plural(step, "{count} year shorter", "{count} years shorter");
    case "amount":
      return up ? t("{percent} more", { percent: fmt.percent(step) }) : t("{percent} less", { percent: fmt.percent(step) });
    case "extra":
      return up ? t("{amount} more each time", { amount: fmt.moneyRounded(step) }) : t("{amount} less each time", { amount: fmt.moneyRounded(step) });
    case "frequency":
      return t("Paid {often}", { often: often().find((one) => one.value === effect.frequency)?.label ?? "" });
    case "fees":
      return t("Without any fees");
    case "interestOnly":
      return t("Repaid from the start");
  }
}
const leverName = (effect: Effect): string =>
  ({ rate: t("Interest rate"), term: t("Term"), amount: t("Loan amount"), extra: t("Extra payment"), frequency: t("Payment frequency"), fees: t("Fees"), interestOnly: t("Interest-only period") })[effect.lever];

export function WhatCounts({ resolved, fmt }: ToolProps) {
  const { spec, schedule, summary } = resolved;
  const effects = useMemo(() => sensitivity(spec, schedule, { amount: summary.loanAmount, upfrontFee: summary.upfrontFee }, MAX_TERM_YEARS), [spec, schedule, summary.loanAmount, summary.upfrontFee]);
  const most = effects.reduce((top, one) => Math.max(top, Math.abs(one.down ?? 0), Math.abs(one.up ?? 0)), 1);
  const line = (effect: Effect, up: boolean) => {
    const amount = up ? effect.up : effect.down;
    if (amount === null) return null;
    return (
      <div className="effect" data-more={amount > 0 ? "" : undefined}>
        <span className="effect-step">{stepOf(effect, up, fmt)}</span>
        <span className="effect-bar" aria-hidden="true">
          <span style={{ width: `${(Math.abs(amount) / most) * 100}%` }} />
        </span>
        <strong>{amount === 0 ? t("No change") : <Signed of={amount}>{fmt.moneyRounded(Math.abs(amount))}</Signed>}</strong>
      </div>
    );
  };
  return (
    <div className="counts">
      <p className="tool-lead">{t("Each thing is moved by one step on its own, and everything else stays. The bars show what that does to interest and fees over the whole loan. The largest comes first.")}</p>
      <ul>
        {effects.map((effect) => (
          <li key={effect.lever}>
            <h3>{leverName(effect)}</h3>
            {line(effect, false)}
            {line(effect, true)}
          </li>
        ))}
      </ul>
    </div>
  );
}
