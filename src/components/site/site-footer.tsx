import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { LogoMark } from "./logo";

export function SiteFooter() {
  return (
    <footer className="border-t border-border/60 print:hidden">
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2">
            <div className="flex items-center gap-2 font-heading text-lg font-semibold">
              <LogoMark className="size-6" /> LoanLens
            </div>
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <ShieldCheck className="size-4 text-brand" /> Free, private, and calculated entirely in your browser.
            </p>
          </div>
          <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground" aria-label="Footer">
            <Link href="/calculator/" className="hover:text-foreground">Calculator</Link>
            <Link href="/#features" className="hover:text-foreground">Features</Link>
            <Link href="/faq/" className="hover:text-foreground">FAQ</Link>
            <Link href="/privacy/" className="hover:text-foreground">Privacy</Link>
            <a href="/sitemap.xml" className="hover:text-foreground">Sitemap</a>
            <a href="https://deadlymind.com/loadout" className="hover:text-foreground">More free tools</a>
            <a href="https://github.com/Deadlymind/loanlens" className="hover:text-foreground">Source on GitHub</a>
          </nav>
        </div>
        <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground">
          LoanLens shows arithmetic, not advice. Results are estimates for illustration and are not financial advice, an offer of
          credit or a lender&apos;s quote. A real loan may round, date and charge things differently.
        </p>
      </div>
    </footer>
  );
}
