import { t as translate } from "../../i18n";
import { COMPOUNDING_LABELS, FREQUENCY_LABELS, termWithPayments, TYPE_LABELS } from "./format";
import type { Resolved } from "./scenario";

/** One line about a loan: a name and an amount, a rate, a date or words. */
export interface Fact {
  label: string;
  minor?: number;
  rate?: number;
  date?: string;
  text?: string;
}

/** What there is to say about a loan, shared by the Excel summary and the printed report. */
export function factsOf(resolved: Resolved): Fact[] {
  const { summary: s, scenario, schedule } = resolved;
  const facts: Fact[] = [
    { label: "Loan", text: scenario.name },
    { label: "Loan amount", minor: s.loanAmount },
  ];
  if (s.principal !== s.loanAmount) facts.push({ label: "Starting balance (with financed fees)", minor: s.principal });
  facts.push(
    { label: "Annual interest rate %", rate: s.rate },
    { label: "Term", text: termWithPayments(s.scheduledPeriods, scenario.frequency) },
    { label: "Start date", date: scenario.startDate },
    { label: "Payment frequency", text: translate(FREQUENCY_LABELS[scenario.frequency].label) },
    { label: "Compounding", text: translate(COMPOUNDING_LABELS[scenario.compounding]) },
    { label: "Repayment type", text: translate(TYPE_LABELS[scenario.type]) },
    { label: "Payment (principal and interest)", minor: s.payment },
  );
  if (s.laterPayment !== null) facts.push({ label: scenario.type === "interestOnly" ? "Payment after the interest-only period" : "Last payment", minor: s.laterPayment });
  facts.push({ label: "Final payment", minor: s.finalPayment });
  if (s.outlayPerPeriod !== s.payment) facts.push({ label: "Payment with fees and charges", minor: s.outlayPerPeriod });
  facts.push({ label: "Number of payments made", text: String(s.periods) }, { label: "Payoff date", date: s.payoffDate }, { label: "Total interest", minor: s.totalInterest });
  if (s.upfrontFee > 0) facts.push({ label: "Up-front fees", minor: s.upfrontFee });
  if (schedule.totals.fee > 0) facts.push({ label: "Recurring loan fees", minor: schedule.totals.fee });
  facts.push({ label: "Total cost (amount borrowed + interest + fees)", minor: s.totalCost });
  if (s.totalCharges > 0) facts.push({ label: "Property tax, insurance and other charges", minor: s.totalCharges });
  if (schedule.totals.extra > 0) facts.push({ label: "Extra payments", minor: schedule.totals.extra });
  facts.push({ label: "Interest per 1.00 of principal", rate: Math.round(s.interestRatio * 1e4) / 1e4 });
  if (s.effective) facts.push({ label: "Effective annual cost % (estimate)", rate: s.effective.effective }, { label: "Nominal annual cost % (estimate)", rate: s.effective.nominal });
  if (s.saved) facts.push({ label: "Interest saved by extra payments", minor: s.saved.interest }, { label: "Payments saved by extra payments", text: String(s.saved.periods) });
  for (const event of schedule.rateEvents) facts.push({ label: "Rate change", date: event.effective }, { label: "Rate after", rate: event.toRate });
  facts.push({ label: "Note", text: translate("Estimates for illustration only. Not financial advice or a lender's quote.") });
  return facts;
}
