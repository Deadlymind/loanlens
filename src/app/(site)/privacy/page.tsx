import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { DesignNote } from "@/design/DesignSwitch";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "LoanLens calculates your loan in your browser. Learn what stays on your device and what a shared link contains.",
  alternates: { canonical: "/privacy/" },
};

const sections: { title: string; body: string[] }[] = [
  {
    title: "The short version",
    body: [
      "LoanLens calculates your payments and generates schedules, charts and exports in your browser. No account or database is needed.",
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
      "LoanLens does not send your loan details to a server to perform calculations.",
      "The site serves static files. For security and reliability, the host may log your IP address, browser type, request time and the requested URL. When you open a shared link, that URL includes the encoded scenario data.",
    ],
  },
  {
    title: "Cookies and local storage",
    body: [
      "LoanLens does not use tracking or advertising cookies. Your browser stores your language, theme, currency and number format locally, along with the scenarios you are editing and any you choose to save.",
      "This information stays on your device. You can remove it at any time by deleting saved scenarios in the app or by clearing the site's data in your browser settings.",
    ],
  },
  {
    title: "Share links",
    body: [
      "The link includes scenario names, loan details and display settings. Anyone with the link can see them. Your device creates the link. When you open it, the calculator reads the data and removes it from the address bar.",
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
      <p className="mt-3 text-sm text-muted-foreground">Last updated: December 23, 2026</p>
      <div className="mt-8 flex items-start gap-3 rounded-2xl border border-brand/30 bg-brand-soft/60 p-5">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand" />
        <p className="text-[15px]">
          <strong>Calculations run on your device.</strong> Only share a link if you want others to see your loan details.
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
              {s.title === "Cookies and local storage" ? <DesignNote /> : null}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
