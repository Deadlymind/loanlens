"use client";
import { useMemo, useState } from "react";
import { plural, t } from "@/i18n";
import { longerThan } from "@/lib/home";
import type { Formatter } from "@/lib/loan/format";
import { ahead, profileOf } from "@/lib/loan/mountain";
import { rise } from "@/lib/loan/rise";
import type { Resolved } from "@/lib/loan/scenario";
import { useLocale } from "@/use-locale";
import { SelectInText } from "../fields";
import { Landscape, type Ridge } from "../landscape";
import { Rich } from "../rich";

const steps = [3, 2, 1];

/** Only what lies ahead of the day on which the rate goes up: before it, nothing changes. */
export function Rising({ resolved, fmt }: { resolved: Resolved; fmt: Formatter }) {
  useLocale();
  const { schedule, spec, summary, scenario } = resolved;
  const whole = useMemo(() => profileOf(schedule, summary.principal, scenario.startDate), [schedule, summary.principal, scenario.startDate]);
  // One day a year to choose from, and at least the first one. The last period has nothing left to work on.
  const choices = useMemo(() => whole.dates.map((_, index) => index).filter((index) => index % 12 === 0 && index < whole.dates.length - 1), [whole]);
  const [year, setYear] = useState(5);
  const at = choices[Math.min(year, choices.length - 1)];
  const date = whole.dates[at];
  const front = useMemo(() => ahead(whole, at), [whole, at]);
  const [day, setDay] = useState<number | null>(null);
  const rises = useMemo(() => steps.flatMap((points) => rise(spec, schedule, date, points, false) ?? []), [spec, schedule, date]);
  const ridges = useMemo<Ridge[]>(
    () => rises.map((one) => ({ id: String(one.points), profile: ahead(profileOf(one.schedule, summary.principal, scenario.startDate), at), frequency: "monthly", tone: `rise-${one.points}` })),
    [rises, summary.principal, scenario.startDate, at],
  );
  const picker = <SelectInText label={t("Day on which the rate goes up")} value={String(choices.indexOf(at))} onChange={(place) => setYear(Number(place))} options={choices.map((index, place) => ({ value: String(place), label: fmt.month(whole.dates[index]) }))} />;
  return (
    <section className="rising" data-long={longerThan(11, ...rises.map((one) => fmt.money(one.payment))) ? "" : undefined}>
      <div className="rising-words">
        <h2>The day the rate goes up</h2>
        <p>If your rate is not fixed for good, the mountain ahead can grow. Each ridge behind it is one point more.</p>
        <p className="rising-when">
          <Rich text={t("Say it happens in {month}.")} parts={{ month: picker }} />
        </p>
        <table role="table">
          <caption className="sr-only">{t("What a higher rate from {date} on would mean", { date: fmt.month(date) })}</caption>
          <thead role="rowgroup">
            <tr role="row">
              {[t("Interest rate"), t("New payment"), t("More each month"), t("More interest")].map((name) => (
                <th key={name} role="columnheader" scope="col">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody role="rowgroup">
            {[...rises].reverse().map((one) => (
              <tr key={one.points} role="row">
                <th role="rowheader" scope="row">
                  <span className={`swatch rise-${one.points}`} aria-hidden="true" />
                  {fmt.percent(one.rate)}
                  <small>{plural(one.points, "+{count} point", "+{count} points")}</small>
                </th>
                {[fmt.money(one.payment), fmt.money(one.more), fmt.moneyRounded(one.moreInterest)].map((value, index) => (
                  <td key={index} role="cell">
                    {value}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Landscape className="rising-land" front={front} frequency="monthly" fmt={fmt} day={day ?? front.days[Math.round(front.days.length / 3)]} onDay={setDay} ridges={ridges} names={false} />
    </section>
  );
}
