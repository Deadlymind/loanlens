"use client";
import { useMemo } from "react";
import { t } from "@/i18n";
import type { Tool } from "@/lib/desk";
import { finishOf } from "@/lib/finish";
import { describePeriods, type Formatter } from "@/lib/loan/format";
import { ahead, dayOf, indexOn, type Profile, profileOf } from "@/lib/loan/mountain";
import type { Refinance } from "@/lib/loan/refinance";
import type { Rise } from "@/lib/loan/rise";
import type { Resolved, Scenario } from "@/lib/loan/scenario";
import { each, nameOf } from "@/lib/say";
import { Landscape, type Ridge } from "../landscape";
import { Outcome, shrinks } from "../outcome";
import { Rich } from "../rich";
import { useToday } from "../use-today";

/** What was asked, answered in large figures, and what the loan comes to. */
export function Answer({ resolved, error, fmt }: { resolved: Resolved; error: string; fmt: Formatter }) {
  const { summary, scenario, schedule, spec, solved } = resolved;
  const big = (text: string) => <b>{text}</b>;
  const payment = <Rich text={each("{amount}", resolved)} parts={{ amount: big(fmt.money(summary.payment)) }} />;
  const later = summary.laterPayment;
  return (
    <div className="answer" data-old={error ? "" : undefined}>
      <p className="answer-head">
        {solved.kind === "payment" ? payment : null}
        {solved.kind === "amount" ? <Rich text={t("{amount} can be borrowed")} parts={{ amount: big(fmt.money(summary.loanAmount)) }} /> : null}
        {solved.kind === "term" ? <Rich text={t("{time} to pay it back")} parts={{ time: big(describePeriods(summary.scheduledPeriods, scenario.frequency)) }} /> : null}
        {solved.kind === "rate" ? <Rich text={t("{rate} a year is the rate")} parts={{ rate: big(fmt.percent(summary.rate)) }} /> : null}
      </p>
      <p className="answer-more">
        {error ? (
          <span role="alert">{t("{reason} What you see is from before.", { reason: t(error) })}</span>
        ) : (
          <>
            {solved.kind === "amount" && solved.price ? `${t("With the deposit that is a price of {price}.", { price: fmt.money(solved.price) })} ` : null}
            {later !== null && scenario.type === "interestOnly" ? `${t("From {date} on it is {payment}.", { date: fmt.month(schedule.rows[spec.interestOnlyPeriods].date), payment: fmt.money(later) })} ` : null}
            {later !== null && scenario.type === "fixedPrincipal" ? `${t("It falls to {payment} by the end.", { payment: fmt.money(later) })} ` : null}
            <Outcome summary={summary} fmt={fmt} />
          </>
        )}
      </p>
    </div>
  );
}

export const mountainOf = (resolved: Resolved): Profile => profileOf(resolved.schedule, resolved.summary.principal, resolved.scenario.startDate);

interface ViewProps {
  tool: Tool;
  resolved: Resolved;
  /** Why the loan as it stands now cannot be worked out. The last mountain then stays, pale. */
  error: string;
  /** The other loans on the desk that do work out. */
  others: readonly Resolved[];
  rises: readonly Rise[];
  swap: Refinance | null;
  day: number | null;
  onDay: (day: number) => void;
  /** The next payment of a loan that is running. */
  next: string;
  onExtra: (extra: Partial<Scenario>) => void;
  fmt: Formatter;
}

/** The mountain of the loan in front. What a tool tries out is drawn around it. */
export function View({ tool, resolved, error, others, rises, swap, day, onDay, next, onExtra, fmt }: ViewProps) {
  const { schedule, base, summary, scenario } = resolved;
  const today = useToday();
  const front = useMemo(() => mountainOf(resolved), [resolved]);
  const plain = tool !== "rates" && tool !== "swap" && tool !== "compare";
  const behind = useMemo(() => (plain && shrinks(summary) ? profileOf(base, summary.principal, scenario.startDate) : null), [plain, base, summary, scenario.startDate]);
  const ridges = useMemo<Ridge[]>(() => {
    if (tool === "rates")
      return rises.map((one) => {
        const whole = profileOf(one.schedule, summary.principal, scenario.startDate);
        const at = indexOn(whole, dayOf(one.date));
        return { id: `rise ${one.points}`, profile: ahead(whole, at), frequency: scenario.frequency, tone: `rise-${one.points}` };
      });
    if (tool === "swap" && swap) {
      const profile = profileOf(swap.next, swap.spec.principal, swap.date);
      const rest = front.balance[swap.made] + front.interest[swap.made];
      return [{ id: "swap", profile, frequency: scenario.frequency, tone: "fresh", cap: true, name: t("New loan"), inFront: profile.top < rest }];
    }
    if (tool === "compare")
      return others
        .map((other, index) => ({ id: other.scenario.id, profile: mountainOf(other), frequency: other.scenario.frequency, tone: `other-${index + 1}`, cap: true, name: nameOf(other.scenario), own: other.scenario.name !== "" }))
        .map((ridge) => ({ ...ridge, inFront: ridge.profile.top < front.top }))
        .sort((a, b) => b.profile.top - a.profile.top);
    return [];
  }, [tool, rises, swap, others, front, summary.principal, scenario.startDate, scenario.frequency]);
  const saved = plain && shrinks(summary) ? summary.saved : null;
  // Somebody looks at a running loan from where it stands today.
  const [first, last] = [front.days[0], front.days[front.days.length - 1]];
  const standing = today && dayOf(today) > first && dayOf(today) < last ? dayOf(today) : first + (last - first) * 0.4;

  return (
    <Landscape
      className="view-land"
      front={front}
      name={tool === "swap" ? t("Old loan") : nameOf(scenario)}
      own={tool !== "swap" && scenario.name !== ""}
      behind={behind}
      ridges={ridges}
      names={plain}
      frequency={scenario.frequency}
      fmt={fmt}
      day={day === null || day < first || day > last ? standing : day}
      onDay={onDay}
      today={today}
      saved={saved ? { months: saved.months, interest: fmt.moneyRounded(saved.interest) } : null}
      finish={plain && !error ? finishOf(resolved, next, onExtra) : undefined}
    />
  );
}
