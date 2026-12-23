"use client";
import { t } from "@/i18n";
import type { Formatter } from "@/lib/loan/format";
import type { Summary } from "@/lib/loan/scenario";
import { Rich } from "./rich";

/** Whether the extra payments change anything: an earlier end, less interest, or both. */
export const shrinks = ({ saved }: Pick<Summary, "saved">): boolean => saved !== null && (saved.interest > 0 || saved.periods > 0);

/** What a loan comes to, in one sentence. Every place that says it says it with this. */
export function Outcome({ summary, fmt }: { summary: Summary; fmt: Formatter }) {
  const { saved, payoffDate, totalInterest } = summary;
  const end = <b>{fmt.month(payoffDate)}</b>;
  if (saved && shrinks(summary)) {
    const less = <b className="is-saved">{fmt.moneyRounded(saved.interest)}</b>;
    const old = fmt.month(saved.basePayoffDate);
    if (saved.periods === 0) return <Rich text={t("Done in {end}, with {saved} less interest.")} parts={{ end, saved: less }} />;
    if (saved.interest === 0) return <Rich text={t("Done in {end} instead of {old}.")} parts={{ end, old }} />;
    return <Rich text={t("Done in {end} instead of {old}, with {saved} less interest.")} parts={{ end, old, saved: less }} />;
  }
  if (totalInterest === 0) return <Rich text={t("Done in {end}, without any interest.")} parts={{ end }} />;
  return <Rich text={t("Done in {end}. The interest alone comes to {interest}.")} parts={{ end, interest: <b className="is-interest">{fmt.moneyRounded(totalInterest)}</b> }} />;
}
