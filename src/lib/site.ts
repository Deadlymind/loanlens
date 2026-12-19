export const siteConfig = {
  name: "LoanLens",
  tagline: "Free loan and mortgage calculator with a full amortization schedule",
  description:
    "Work out loan and mortgage payments in your browser for free. See every payment in a full amortization schedule, add extra payments, fees and rate changes, solve for the amount, term or rate, compare up to four scenarios, and export to CSV or Excel. Nothing you type leaves your device.",
  /** Set NEXT_PUBLIC_SITE_URL at build time to your production URL. */
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  keywords: [
    "loan calculator",
    "mortgage calculator",
    "amortization schedule",
    "amortization calculator",
    "extra payment calculator",
    "bi-weekly mortgage calculator",
    "interest-only loan calculator",
    "loan comparison calculator",
    "mortgage payoff calculator",
    "APR calculator",
  ],
};

export const navLinks = [
  { href: "/#features", label: "Features" },
  { href: "/#method", label: "The maths" },
  { href: "/faq/", label: "FAQ" },
  { href: "/privacy/", label: "Privacy" },
];
