import { t } from "@/i18n";
import { extraToFinishBy } from "./loan/aim";
import { fromMinor } from "./loan/money";
import type { Resolved } from "./loan/scenario";

/** What the flag at the end of a loan needs. Moving it asks: which extra with every payment gets there by that day? */
export function finishOf({ spec, schedule, base, digits }: Resolved, onExtra: (extra: number) => void) {
  const count = schedule.rows.length;
  const most = base.rows.length;
  const reach = (wanted: number) => {
    const payment = Math.min(most, Math.max(1, wanted));
    if (payment === count) return;
    const found = extraToFinishBy({ ...spec, extraPerPeriod: 0 }, base.rows[payment - 1].date);
    // Before the first possible end there is only paying off everything at once.
    onExtra(fromMinor(found.ok ? found.extra : spec.principal, digits));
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
