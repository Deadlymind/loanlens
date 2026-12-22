import type { Metadata } from "next";
import { faqs } from "@/lib/faq";

export const metadata: Metadata = {
  title: "Questions and answers",
  description: "How LoanLens works out payments, rounds amounts and handles extra payments, rising rates, refinancing, fees and currencies, and what happens to the figures you type.",
  alternates: { canonical: "/faq/" },
};

const structured = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((one) => ({ "@type": "Question", name: one.q, acceptedAnswer: { "@type": "Answer", text: one.a } })),
};

export default function FaqPage() {
  return (
    <div className="reading faq">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structured) }} />
      <h1>Questions and answers</h1>
      {faqs.map((one) => (
        <details key={one.q} name="faq">
          <summary>{one.q}</summary>
          <p>{one.a}</p>
        </details>
      ))}
    </div>
  );
}
