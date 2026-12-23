export const siteConfig = {
  name: "LoanLens",
  tagline: "Loan and mortgage calculator with every payment",
  description:
    "See your loan as a mountain and watch extra payments shrink it. LoanLens works out every payment to the cent, with fees, rate changes, refinancing and exports to Excel, CSV and your calendar. Free, and nothing you type leaves your device.",
  /** Set NEXT_PUBLIC_SITE_URL at build time to your production URL. */
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  source: "https://github.com/Deadlymind/loanlens",
  keywords: [
    "loan calculator",
    "mortgage calculator",
    "amortization schedule",
    "amortization calculator",
    "extra payment calculator",
    "mortgage payoff calculator",
    "refinance calculator",
    "bi-weekly mortgage calculator",
    "interest-only loan calculator",
    "loan comparison calculator",
  ],
};
