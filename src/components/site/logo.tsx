import Link from "next/link";
import { cn } from "@/lib/utils";

/** A lens held over a falling loan balance. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-7 shrink-0", className)}>
      <rect width="32" height="32" rx="9" className="fill-brand" />
      <path d="M6.5 9.5c5.5.3 11 3.4 13.5 10.5" className="stroke-brand-foreground/45" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <circle cx="14.5" cy="14.5" r="6.75" className="stroke-brand-foreground" strokeWidth="2.4" fill="none" />
      <path d="m19.6 19.6 5.4 5.4" className="stroke-brand-foreground" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M10.4 12.3c2.9.5 5.6 2.2 7.2 5" className="stroke-brand-foreground" strokeWidth="1.9" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link translate="no" href="/" className={cn("flex items-center gap-2 font-heading text-[19px] font-semibold tracking-tight", className)}>
      <LogoMark />
      <span>
        Loan<span className="text-brand italic">Lens</span>
      </span>
    </Link>
  );
}
