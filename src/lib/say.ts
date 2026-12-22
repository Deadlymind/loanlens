import { t } from "@/i18n";
import type { Frequency } from "./loan/dates";
import { describeMonths, paymentCount, type Formatter } from "./loan/format";
import type { Note } from "./loan/scenario";

/** "1,199.10 a month": whole phrases, because languages order them differently. */
export function each(amount: string, frequency: Frequency): string {
  switch (frequency) {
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
