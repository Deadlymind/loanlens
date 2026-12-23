export const faqs: { q: string; a: string }[] = [
  {
    q: "What does the mountain show?",
    a: "Time runs along the ground, and the height is what is still to be paid. Blue is the loan, coral is the interest still to come, and the white line on top is the way down. With extra payments the mountain gets smaller, and the pale ridge behind it is the same loan without them. The flag stands on the day of the last payment, and each tree on the free ground is a year you are done sooner.",
  },
  {
    q: "Is LoanLens really free?",
    a: "Yes. There is no account, no advertising and no paid part, and the source code is public.",
  },
  {
    q: "Are the numbers I enter sent anywhere?",
    a: "No. LoanLens works everything out in your browser and keeps your loans there. A link you share carries the names and figures of the loans on your desk, so whoever has it can read them. They stand behind the # sign, a part of the address that browsers do not send to a server.",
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
    q: "What do the four choices under “Work out” do?",
    a: "A loan links four numbers: the amount, the interest rate, the term and the payment. Give any three and LoanLens works out the fourth. You can find the payment for a loan, the amount a given payment repays, how long a given payment takes to clear a loan, or the interest rate implied by an amount, term and payment. The rate is found numerically, since there is no formula that isolates it.",
  },
  {
    q: "How do I find out what it takes to be done by a certain day?",
    a: "Drag the flag to that day, or enter it under “Pay extra”. LoanLens looks for the smallest extra payment, to the cent, with which the last payment falls on or before that day. On a loan you are paying back already, a new extra begins with the next payment, and what you paid extra before stays in the figures. If you know what you can pay instead, enter that and read off when the loan is done, or how large a loan it would repay.",
  },
  {
    q: "How do extra payments work here?",
    a: "You can add an amount to every payment, an amount once a year in a month you choose, and one-off lump sums on specific dates. Extra payments go straight to the balance on a payment date while the regular payment stays the same, so the loan ends sooner. LoanLens compares the result with the same loan without extras and shows the time and interest saved.",
  },
  {
    q: "How are rate changes handled?",
    a: "Add a date and a new rate for each change, as on an adjustable-rate loan or a mortgage that renews. The new rate applies from the first payment period that starts on or after that date. You choose what gives way: the payment, which is worked out anew so that the loan still ends on time, or the end, which moves while the payment stays the same. A table shows what each change does. Extra payments you have made do not lower the new payment, they shorten the loan instead.",
  },
  {
    q: "What does “If rates rise” work out?",
    a: "The same loan with a rate that is one, two or three points higher from the day you choose until the end. Everything else stays as it is, and you decide whether the payment grows or the end moves. It is a what-if and no forecast: nobody knows what rates will do.",
  },
  {
    q: "When does it pay to refinance?",
    a: "LoanLens lets the old loan and the new one run side by side from the day of the switch and adds up the interest, the fees and what the switch costs. The switch has paid for itself with the first payment after which the new loan has cost no more than the old one would have. A new loan that runs longer can fall behind again later, and then that is said as well. Taxes, and any cost you do not enter, are left out.",
  },
  {
    q: "What is the difference between payment frequency and compounding?",
    a: "Payment frequency is how often you pay: monthly, twice a month, every two weeks, weekly or quarterly. Compounding is how often interest is added when the rate is quoted. Most loans compound each time a payment is due, which is the default. Some markets quote differently; Canadian fixed-rate mortgages, for example, compound semi-annually, and you can choose that convention.",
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
    q: "What is left out?",
    a: "Interest by the day: every period counts as equally long, while some lenders count the days, so that February costs a little less than March. Penalties for paying early, taxes, exchange rates and inflation are left out as well. The figures are those of a loan that is paid on time from the first day to the last.",
  },
  {
    q: "Can I use a currency other than dollars?",
    a: "Yes. Choose a currency symbol and a number format, for example euros written as 1.234,56. This only changes how amounts are displayed and how many decimal places the currency uses (yen has none). LoanLens does not convert between currencies or use exchange rates.",
  },
  {
    q: "How do I compare loans?",
    a: "Under “Compare” up to four loans stand side by side, in a table and as mountains one behind the other. A new one starts as a copy of the loan you are looking at, so you can change one thing at a time. The table shows how far each figure is from the first loan. Loans you have saved can be put beside the others too.",
  },
  {
    q: "What can I take with me?",
    a: "An Excel workbook (.xlsx) with every payment, the years and a summary, or the schedule as a CSV file. A report for paper, which you can save as a PDF in the print window of your browser. The payment dates as a calendar file, with a reminder if you want one. And a link that opens the loans on another device.",
  },
  {
    q: "Does it work offline?",
    a: "Yes, after the first visit. LoanLens then stays on your device and needs no connection for the figures or the files. You can also install it like an app from the menu of your browser.",
  },
  {
    q: "I used the classic design before. Where are my loans?",
    a: "They open here as well. LoanLens has two designs, and each keeps its own loans. This one copies what you have saved in the classic design and leaves the original there as it is. What you change here is not carried back.",
  },
];
