import { t } from "@/i18n";
import { LETTERS, SAMPLE_NAME } from "./desk";
import type { Frequency } from "./loan/dates";
import { describeMonths, paymentCount, type Formatter } from "./loan/format";
import type { Note, Resolved, Scenario } from "./loan/scenario";

/** What a loan is called on the page: its own name, or the letter of its place. */
export const nameOf = (loan: Pick<Scenario, "name" | "slot">): string => (loan.name === SAMPLE_NAME ? t(SAMPLE_NAME) : loan.name || t("Loan {letter}", { letter: LETTERS[loan.slot] ?? "A" }));

/** "1,199.10 a month": whole phrases, because languages order them differently. A loan that is paid back in one go is paid once. */
export function each(amount: string, { summary, scenario }: Pick<Resolved, "summary" | "scenario">): string {
  if (summary.scheduledPeriods === 1) return t("{amount} once", { amount });
  switch (scenario.frequency) {
    case "monthly":
      return t("{amount} a month", { amount });
    case "semimonthly":
      return t("{amount} twice a month", { amount });
    case "biweekly":
      return t("{amount} every two weeks", { amount });
    case "weekly":
      return t("{amount} a week", { amount });
    case "quarterly":
      return t("{amount} a quarter", { amount });
  }
}

export const sooner = (months: number): string => t("{time} sooner", { time: describeMonths(months) });

/** What is worth knowing about a result, in one sentence each. */
export function noteText(note: Note, fmt: Formatter): string {
  switch (note.kind) {
    case "belowInterest":
      return t("At least once the payment is smaller than the interest due. That payment is counted as interest only.");
    case "bigLast":
      return t("The last payment is {last} instead of {usual}. The payment is rounded to whole cents, and at this rate what is left over grows until the end.", { last: fmt.money(note.payment), usual: fmt.money(note.usual) });
    case "endsEarly":
      return t("The loan ends {payments} early. The payment is rounded up to a whole cent, and at this rate that is enough to get there sooner.", { payments: paymentCount(note.count) });
    case "lumpsUnused":
      return t("{amount} of your lump sums is not needed: the loan is paid off before.", { amount: fmt.money(note.amount) });
    case "lumpBeforeStart":
      return t("The lump sum of {date} lies before the start of the loan and counts with the first payment.", { date: fmt.date(note.date) });
    case "rateBeforeStart":
      return t("The rate of {rate} from {date} applies from the first payment on, because the loan starts later.", { rate: fmt.percent(note.rate), date: fmt.date(note.date) });
    case "rateAfterEnd":
      return t("The rate change of {date} comes too late to change a payment.", { date: fmt.date(note.date) });
    case "extraAfterEnd":
      return t("The extra payments start on {date}, after the loan is paid off, so they do not count.", { date: fmt.date(note.date) });
  }
}

/** How often, as it stands in a sentence. */
export const often = (): { value: Frequency; label: string }[] => [
  { value: "monthly", label: t("every month") },
  { value: "semimonthly", label: t("twice a month") },
  { value: "biweekly", label: t("every two weeks") },
  { value: "weekly", label: t("every week") },
  { value: "quarterly", label: t("every quarter") },
];

/** The words around a number that change with it: "1 year", "30 years". The number itself is a field. */
export function around(text: string, count: number): [string, string] {
  const at = text.indexOf(String(count));
  return at < 0 ? ["", ` ${text}`] : [text.slice(0, at), text.slice(at + String(count).length)];
}
