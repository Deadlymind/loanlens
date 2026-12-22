import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Loan and mortgage calculator",
  description: "Work out a loan or mortgage in one sentence: payment, amount, term or rate. With extra payments, fees, rising rates, refinancing, a schedule of every payment, and exports to Excel, CSV and your calendar.",
  alternates: { canonical: "/calculator/" },
};

export default function CalculatorPage() {
  return (
    <div className="reading">
      <h1>Loan and mortgage calculator</h1>
    </div>
  );
}
