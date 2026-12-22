import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: { absolute: "Page not found | LoanLens" }, robots: { index: false } };

export default function NotFound() {
  return (
    <div className="lost">
      <h1>You are off the path</h1>
      <p className="lead">There is no page at this address. The link may be old, or a letter is missing.</p>
      <p>
        <Link className="button" href="/calculator/">
          Open the calculator
        </Link>{" "}
        <Link className="quiet" href="/">
          Home
        </Link>
      </p>
    </div>
  );
}
