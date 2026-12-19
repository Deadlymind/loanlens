import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "LoanLens calculates everything in your browser. No uploads, no accounts, no database and no tracking. Your loan details never leave your device.",
  alternates: { canonical: "/privacy/" },
};

const sections: { title: string; body: string[] }[] = [
  {
    title: "The short version",
    body: [
      "LoanLens never receives the numbers you enter. Every payment, schedule, chart and export is produced by code running inside your own browser tab. We have no servers that process loan details, no database and no user accounts.",
    ],
  },
  {
    title: "What happens to what you type",
    body: [
      "Amounts, rates, dates, fees and scenario names are kept in the page's memory and used only to calculate the results you see.",
      "CSV files, Excel workbooks and printed reports are generated on your device and saved or printed through your browser's normal download and print features.",
    ],
  },
  {
    title: "Data we collect",
    body: [
      "LoanLens does not collect, store or transmit your loan details or any personal information.",
      "The site is delivered as static files. Like any website, the hosting provider that serves those files may keep standard technical access logs (such as IP address, browser type and time of request) for security and reliability. These logs never contain anything you enter into the calculator.",
    ],
  },
  {
    title: "Cookies and local storage",
    body: [
      "LoanLens does not use tracking or advertising cookies. Three things are saved in your browser's local storage so they persist between visits: your light or dark theme preference; your current session (the scenarios you are working on, and your currency and number format); and any scenarios you choose to save with the Save button.",
      "This information stays on your device. You can remove it at any time by deleting saved scenarios in the app or by clearing the site's data in your browser settings.",
    ],
  },
  {
    title: "Share links",
    body: [
      "When you create a share link, the numbers of your scenarios are encoded into the link itself. Nothing is uploaded to create it. Anyone who has the link can see those numbers, so share it only with people you want to see them. Opening a shared link reads the numbers from the address and then removes them from the address bar.",
    ],
  },
  {
    title: "Clipboard",
    body: ["The Copy button in the share dialog writes the link to your clipboard when you press it. LoanLens never reads your clipboard."],
  },
  {
    title: "Third parties",
    body: [
      "No third-party analytics, advertising or tracking scripts are loaded. Fonts are bundled with the site rather than fetched from a font service. The one open-source library used for exports (fflate, for packaging Excel files) is bundled and runs locally.",
    ],
  },
  {
    title: "Not financial advice",
    body: ["LoanLens is a calculator. Its results are estimates for illustration and are not financial advice, an offer of credit or a lender's quote."],
  },
  {
    title: "Changes to this policy",
    body: ["If this policy changes, the updated version will be published on this page with a new revision date."],
  },
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
      <p className="text-sm font-medium text-brand">Privacy</p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight">Privacy policy</h1>
      <p className="mt-3 text-sm text-muted-foreground">Last updated: December 19, 2026</p>
      <div className="mt-8 flex items-start gap-3 rounded-2xl border border-brand/30 bg-brand-soft/60 p-5">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand" />
        <p className="text-[15px]">
          <strong>Your numbers stay on your device.</strong> LoanLens has no backend: it cannot see, store or share what you enter.
        </p>
      </div>
      <div className="mt-10 space-y-10">
        {sections.map((s) => (
          <section key={s.title}>
            <h2 className="text-xl font-semibold tracking-tight">{s.title}</h2>
            <div className="mt-3 space-y-3 leading-relaxed text-muted-foreground">
              {s.body.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
