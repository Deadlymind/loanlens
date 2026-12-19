import type { Metadata } from "next";
import { Suspense } from "react";
import { Calculator, CalculatorSkeleton } from "@/components/calculator/calculator";

export const metadata: Metadata = {
  title: "Loan and mortgage calculator",
  description:
    "Calculate loan and mortgage payments with a full amortization schedule. Add extra payments, fees and rate changes, solve for the amount, term or rate, compare scenarios and export to CSV or Excel.",
  alternates: { canonical: "/calculator/" },
};

export default function CalculatorPage() {
  return (
    <Suspense fallback={<CalculatorSkeleton />}>
      <Calculator />
    </Suspense>
  );
}
