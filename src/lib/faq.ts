export const faqs: { q: string; a: string }[] = [
  {
    q: "Is LoanLens really free?",
    a: "Yes. LoanLens is free to use with no account, no ads and no limits on the number of calculations, scenarios or exports.",
  },
  {
    q: "Are the numbers I enter sent anywhere?",
    a: "No. Every calculation runs in your own browser. There is no server that receives your loan details, no database and no analytics. Scenarios you save are kept in your browser's local storage on your device, and a share link carries the numbers inside the link itself.",
  },
  {
    q: "Is this financial advice or a quote from a lender?",
    a: "No. LoanLens shows the arithmetic of a loan: what the payment, interest and balance would be for the numbers you enter. The results are estimates for illustration. They are not financial advice, an offer of credit or a lender's quote, and the calculator does not recommend what to borrow or which product to choose. A real lender may round, date and charge things differently.",
  },
  {
    q: "How is the payment calculated?",
    a: "For a standard loan the payment is P × i ÷ (1 − (1 + i)^−n), where P is the amount borrowed, i is the interest rate for one payment period and n is the number of payments. For example, 200,000 at 6% over 30 years with monthly payments gives 1,199.10 a month. Each period, interest is the balance multiplied by the period rate; the rest of the payment reduces the balance.",
  },
  {
    q: "How are amounts rounded?",
    a: "All money is held as whole minor units, such as cents. When a calculation produces a fraction of a cent, it is rounded half up to the nearest cent. Interest is rounded once per period and the balance only ever changes by whole cents, so errors cannot build up over hundreds of payments. The final payment is adjusted so the balance ends at exactly zero.",
  },
  {
    q: "Why is my last payment different from the others?",
    a: "Because the regular payment is rounded to the nearest cent, a few cents are over- or under-paid each period. The last payment is set to whatever clears the remaining balance, so it is usually slightly higher or lower than the rest. With extra payments it can be much smaller, because the loan ends part-way through a period's usual payment.",
  },
  {
    q: "What does \"solve for\" do?",
    a: "A loan links four numbers: the amount, the interest rate, the term and the payment. Give any three and LoanLens works out the fourth. You can find the payment for a loan, the amount a given payment repays, how long a given payment takes to clear a loan, or the interest rate implied by an amount, term and payment. The rate is found numerically, since there is no formula that isolates it.",
  },
  {
    q: "What is the difference between payment frequency and compounding?",
    a: "Payment frequency is how often you pay: monthly, twice a month, every two weeks, weekly or quarterly. Compounding is how often interest is added when the rate is quoted. Most loans compound each time a payment is due, which is the default. Some markets quote differently; Canadian fixed-rate mortgages, for example, compound semi-annually, and you can choose that convention.",
  },
  {
    q: "How do extra payments work here?",
    a: "You can add an amount to every payment, an amount once a year in a month you choose, and one-off lump sums on specific dates. Extra payments go straight to the balance on a payment date while the regular payment stays the same, so the loan ends sooner. LoanLens compares the result with the same loan without extras and shows the time and interest saved.",
  },
  {
    q: "How are rate changes handled?",
    a: "Add a date and a new rate for each change, as on an adjustable-rate loan or a mortgage that renews. The new rate applies from the first payment period that starts on or after that date. For level-payment loans the payment is recalculated so the scheduled balance is cleared over the payments still to come, and a table shows what each change does to the payment. Extra payments you have made do not lower the recalculated payment; they shorten the loan instead.",
  },
  {
    q: "What is the effective annual cost, and why is it called an estimate?",
    a: "It is a single yearly percentage that folds up-front and recurring loan fees into the interest rate. LoanLens finds the rate per period at which all the payments and fees are worth exactly the money you receive, then compounds it over a year. It treats every period as the same length and leaves out tax and insurance. Official figures such as APR, APRC or a comparison rate follow detailed national rules, so a lender's figure can differ.",
  },
  {
    q: "Are property tax and insurance part of the loan cost?",
    a: "They are shown separately. You can enter property tax, insurance and other regular charges to see the full amount leaving your account each period, but they are not included in total interest, total cost or the effective annual cost, because they are not a cost of borrowing.",
  },
  {
    q: "Can I use a currency other than dollars?",
    a: "Yes. Choose a currency symbol and a number format, for example euros written as 1.234,56. This only changes how amounts are displayed and how many decimal places the currency uses (yen has none). LoanLens does not convert between currencies or use exchange rates.",
  },
  {
    q: "How do I compare loans?",
    a: "Add up to four scenarios. Each new one starts as a copy of the scenario you are viewing, so you can change one thing at a time. The Compare tab puts the scenarios side by side, shades the values that differ from the first scenario and shows the size of each difference.",
  },
  {
    q: "What can I export?",
    a: "The full schedule can be downloaded as a CSV file or an Excel workbook (.xlsx) with the schedule, a yearly roll-up and a summary. There is also a print-friendly report, which you can save as a PDF from your browser's print dialog.",
  },
  {
    q: "Does it work offline?",
    a: "Once the calculator page has loaded, calculations, charts and exports keep working without a connection, because nothing depends on a server.",
  },
];
