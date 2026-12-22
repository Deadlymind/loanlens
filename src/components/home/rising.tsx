"use client";
import { useMemo, useState } from "react";
import { plural, t } from "@/i18n";
import type { Formatter } from "@/lib/loan/format";
import { ahead, nearest, profileOf } from "@/lib/loan/mountain";
import { rise } from "@/lib/loan/rise";
import type { Resolved } from "@/lib/loan/scenario";
import { useLocale } from "@/use-locale";
import { Landscape, type Ridge } from "../landscape";

const steps = [3, 2, 1];

export function Rising({ resolved, fmt }: { resolved: Resolved; fmt: Formatter }) {
  useLocale();
  const { schedule, spec, summary, scenario } = resolved;
  const front = useMemo(() => profileOf(schedule, summary.principal, scenario.startDate), [schedule, summary.principal, scenario.startDate]);
  const [day, setDay] = useState(() => front.days[Math.min(60, front.days.length - 1)]);
  // A rise on the last day would find nothing left to work on.
  const at = Math.min(nearest(front, day), front.days.length - 2);
  const date = front.dates[at];
  const rises = useMemo(() => steps.flatMap((points) => rise(spec, schedule, date, points, false) ?? []), [spec, schedule, date]);
  const ridges = useMemo<Ridge[]>(
    () => rises.map((one) => ({ id: String(one.points), profile: ahead(profileOf(one.schedule, summary.principal, scenario.startDate), at), frequency: "monthly", tone: `rise-${one.points}`, label: `+${one.points}` })),
    [rises, summary.principal, scenario.startDate, at],
  );
  return (
    <section className="rising">
      <div className="rising-words">
        <h2>The day the rate goes up</h2>
        <p>If your rate is not fixed for good, the mountain ahead can grow. Walk to the year in which it might happen and see what one, two or three points more would mean.</p>
        <table>
          <caption className="sr-only">{t("What a higher rate from {date} on would mean", { date: fmt.month(date) })}</caption>
          <thead>
            <tr>
              <th scope="col">{t("Rate")}</th>
              <th scope="col">{t("New payment")}</th>
              <th scope="col">{t("More each month")}</th>
              <th scope="col">{t("More interest")}</th>
            </tr>
          </thead>
          <tbody>
            {[...rises].reverse().map((one) => (
              <tr key={one.points}>
                <th scope="row">
                  <span className={`swatch rise-${one.points}`} aria-hidden="true" />
                  {fmt.percent(one.rate)}
                  <small>{plural(one.points, "+{count} point", "+{count} points")}</small>
                </th>
                <td>{fmt.money(one.payment)}</td>
                <td>{fmt.money(one.more)}</td>
                <td>{fmt.moneyRounded(one.moreInterest)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Landscape className="rising-land" front={front} frequency="monthly" fmt={fmt} day={front.days[at]} onDay={setDay} ridges={ridges} names={false} />
    </section>
  );
}
