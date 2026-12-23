/** What LoanLens is and is not. It stands wherever the figures leave the page: under them, on paper and in the workbook. */
export const arithmetic = "LoanLens does arithmetic with the figures you give it. That is no advice and no offer, and a lender may round, date and charge differently.";
export const leftOut = "Every period counts as equally long. Lenders who count the days charge a little less for February and a little more for March. Penalties for paying early, taxes, exchange rates and inflation are not in the figures.";

/** Plain-language explanations of the words the calculator uses. */
export const terms: { term: string; text: string }[] = [
  { term: "Repaid", text: "The part of a payment that makes the loan smaller. Lenders call it the principal." },
  { term: "Still owed", text: "What is left of the loan after a payment. The interest still to come is not in it." },
  { term: "Interest", text: "What the lender charges for the use of the money. Each period it is worked out on the balance you still owe, so it shrinks as the balance falls." },
  { term: "Term", text: "How long the loan is scheduled to take to repay in full. A longer term means smaller payments and more interest in total." },
  { term: "Amortization", text: "Repaying a loan through regular payments that cover the interest and gradually pay down the principal. An amortization schedule lists every payment and what it does to the balance." },
  { term: "Payment frequency", text: "How often you make a payment. Paying every two weeks means 26 payments a year. Paying twice a month means 24." },
  { term: "Compounding", text: "How often interest is added when the rate is quoted. A rate compounded more often costs slightly more over a year than the same rate compounded less often." },
  { term: "Interest-only period", text: "A stretch at the start when payments cover only the interest, so the balance does not fall. Payments rise once principal repayments begin." },
  { term: "Equal repayments", text: "A loan where the same amount of principal is repaid every period. The interest part shrinks, so the total payment falls over time." },
  { term: "Extra payment", text: "Money paid on top of the required payment. It reduces the balance directly, which cuts the interest charged afterwards and ends the loan sooner." },
  { term: "One-off sum", text: "A one-off extra payment, for example from a bonus." },
  { term: "Fees at the start", text: "A cost charged when the loan starts. It can be paid at the start or added to the loan (financed), in which case you also pay interest on it." },
  { term: "Effective annual cost", text: "A single yearly percentage that folds the loan's fees into its interest rate, so loans with different fees can be compared like for like. Lenders publish regulated versions of this figure (APR, APRC, comparison rate) using their own country's rules; the one shown here is an estimate." },
  { term: "Rate change", text: "A new interest rate that applies from a given date, as happens on adjustable-rate loans or when a fixed-rate mortgage renews." },
  { term: "Total cost", text: "The loan itself, all its interest and all its fees: everything the lender gets. Tax, insurance and other charges are not in it." },
];

export const methodNotes: { title: string; text: string }[] = [
  {
    title: "Rounding",
    text: "All money is held as whole minor units (cents, pence, yen). Whenever a calculation gives a fraction of a minor unit, it is rounded half up to the nearest one. Each period's interest is rounded once, and balances only change by whole minor units, so nothing drifts over a long schedule.",
  },
  {
    title: "Level payment",
    text: "Payment = P × i ÷ (1 − (1 + i)^−n), where P is the amount, i the interest rate per payment period and n the number of payments. The result is rounded to the nearest minor unit.",
  },
  {
    title: "Rate per period",
    text: "When interest compounds as often as you pay, i is the annual rate divided by the payments in a year. Otherwise i = (1 + r ÷ m)^(m ÷ n) − 1, where m is the number of compounding periods and n the number of payments in a year.",
  },
  {
    title: "Last payment",
    text: "Because payments are rounded, the last one is whatever clears the remaining balance exactly, usually a little more or less than the others.",
  },
  {
    title: "Effective annual cost",
    text: "The rate per period at which all loan payments, extra payments and recurring loan fees are worth exactly the money received (the amount borrowed minus up-front fees), compounded over a year: (1 + j)^n − 1. Periods are treated as equally long. Property tax, insurance and other charges are left out.",
  },
  {
    title: "Extra payments and recalculated payments",
    text: "Extra payments reduce the balance on the payment date and never lower the regular payment. When the payment is recalculated, at a rate change or at the end of an interest-only period, it is based on the balance the loan would have had without any extra payments, spread over the payments still scheduled. Extras therefore always end the loan sooner.",
  },
  {
    title: "What is left out",
    text: leftOut,
  },
  {
    title: "When payments fall due",
    text: "The first payment is one period after the start date. Monthly and quarterly dates keep the day of the month where it exists; semi-monthly payments fall on the start day and 15 days later; weekly and bi-weekly payments are 7 and 14 days apart.",
  },
];
