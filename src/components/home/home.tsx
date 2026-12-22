"use client";
import { useDeferredValue, useMemo, useState } from "react";
import { type Basics, loanFrom, sampleBasics, work } from "@/lib/home";
import { useFormat } from "../use-format";
import { Cents } from "./cents";
import { Hero } from "./hero";
import { Inside } from "./inside";
import { Rising } from "./rising";
import { Two } from "./two";
import "./home.css";

/** The whole page is about one loan. Change it at the top, and everything below is worked out again. */
export function Home() {
  const [basics, setBasics] = useState<Basics>(sampleBasics);
  const fmt = useFormat();
  // The mountain follows the hand at once. The rest of the page may be a moment behind.
  const calm = useDeferredValue(basics);
  const resolved = useMemo(() => work(loanFrom(calm), fmt.digits), [calm, fmt.digits]);
  return (
    <>
      <Hero basics={basics} onChange={(patch) => setBasics((now) => ({ ...now, ...patch }))} fmt={fmt} />
      <Inside resolved={resolved} fmt={fmt} />
      <Two basics={calm} fmt={fmt} />
      <Rising resolved={resolved} fmt={fmt} />
      <Cents basics={calm} resolved={resolved} fmt={fmt} />
    </>
  );
}
