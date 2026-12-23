import { t } from "@/i18n";
import { extraToFinishBy } from "./loan/aim";
import { changedExtra, specWith } from "./loan/extra";
import { fromMinor } from "./loan/money";
import type { Resolved, Scenario } from "./loan/scenario";

/** What the flag at the end of a loan needs. Moving it asks: which extra with every payment gets there by that day? `next` is the next payment of a running loan. */
export function finishOf(resolved: Resolved, next: string, onExtra: (extra: Partial<Scenario>) => void) {
  const { scenario, schedule, base, digits } = resolved;
  const count = schedule.rows.length;
  const most = base.rows.length;
  const reach = (wanted: number) => {
    const payment = Math.min(most, Math.max(1, wanted));
    if (payment === count) return;
    const spec = specWith(resolved, changedExtra(scenario, 0, next));
    const found = extraToFinishBy(spec, base.rows[payment - 1].date);
    // Before the first possible end there is only paying off everything at once.
    onExtra(changedExtra(scenario, fromMinor(found.ok ? found.extra : spec.principal, digits), next));
  };
  return {
    label: t("End of the loan"),
    count,
    most,
    onPick: (date: string) => {
      const after = base.rows.findIndex((row) => row.date > date);
      reach(after < 0 ? most : after);
    },
    onStep: (by: number) => reach(count + by),
  };
}
