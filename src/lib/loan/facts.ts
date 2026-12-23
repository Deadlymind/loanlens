import { t } from "../../i18n";
import { COMPOUNDING_LABELS, FREQUENCY_LABELS, termWithPayments, TYPE_LABELS } from "./format";
import { minorToPlain } from "./money";
import type { Resolved } from "./scenario";

/** One line about a loan: a name and an amount, a rate, a date or words, all of it in the language of the page. */
export interface Fact {
  label: string;
  minor?: number;
  rate?: number;
  date?: string;
  text?: string;
}

/** What there is to say about a loan, shared by the Excel summary and the printed report. A figure has the name here that it has on the page. */
export function factsOf(resolved: Resolved): Fact[] {
  const { summary: s, scenario, schedule, digits } = resolved;
  const last = schedule.rows[schedule.rows.length - 1];
  const facts: Fact[] = [
    { label: t("Loan"), text: scenario.name },
    { label: t("Loan amount"), minor: s.loanAmount },
  ];
  if (s.principal !== s.loanAmount) facts.push({ label: t("Loan with the fees added"), minor: s.principal });
  facts.push(
    { label: t("Annual interest rate %"), rate: s.rate },
    { label: t("Term"), text: termWithPayments(s.scheduledPeriods, scenario.frequency) },
    { label: t("Start date"), date: scenario.startDate },
    { label: t("Payment frequency"), text: t(FREQUENCY_LABELS[scenario.frequency]) },
    { label: t("Compounding"), text: t(COMPOUNDING_LABELS[scenario.compounding]) },
    { label: t("Repayment type"), text: t(TYPE_LABELS[scenario.type]) },
    { label: t("Payment (principal and interest)"), minor: s.payment },
  );
  if (s.laterPayment !== null && scenario.type === "interestOnly") facts.push({ label: t("Payment after the interest-only period"), minor: s.laterPayment });
  if (s.outlayPerPeriod !== s.payment) facts.push({ label: t("Payment with fees and charges"), minor: s.outlayPerPeriod });
  facts.push({ label: t("Payments"), text: String(s.periods) }, { label: t("Last payment"), minor: last.payment + last.extra }, { label: t("Date of the last payment"), date: last.date }, { label: t("Total interest"), minor: s.totalInterest });
  if (s.upfrontFee > 0) facts.push({ label: t("Fees at the start"), minor: s.upfrontFee });
  if (schedule.totals.fee > 0) facts.push({ label: t("Recurring loan fees"), minor: schedule.totals.fee });
  facts.push({ label: t("Total cost (amount borrowed + interest + fees)"), minor: s.totalCost });
  if (s.totalCharges > 0) facts.push({ label: t("Property tax, insurance and other charges"), minor: s.totalCharges });
  if (schedule.totals.extra > 0) facts.push({ label: t("Extra payments"), minor: schedule.totals.extra });
  facts.push({ label: t("Interest for each {one} borrowed", { one: minorToPlain(10 ** digits, digits) }), rate: Math.round(s.interestRatio * 1e4) / 1e4 });
  if (s.effective) facts.push({ label: t("Effective annual cost % (estimate)"), rate: s.effective.effective }, { label: t("Nominal annual cost % (estimate)"), rate: s.effective.nominal });
  if (s.saved) facts.push({ label: t("Interest saved by extra payments"), minor: s.saved.interest }, { label: t("Payments saved by extra payments"), text: String(s.saved.periods) });
  for (const event of schedule.rateEvents) facts.push({ label: t("Rate change"), date: event.effective }, { label: t("Rate after"), rate: event.toRate }, { label: t("Payment after"), minor: event.toPayment });
  facts.push({ label: t("Note"), text: t("Estimates for illustration only. Not financial advice or a lender's quote.") });
  return facts;
}
