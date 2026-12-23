"use client";
import { useMemo, useSyncExternalStore } from "react";
import { makeFormatter, type Formatter } from "@/lib/loan/format";
import { useLocale } from "@/use-locale";

const never = () => () => undefined;

/**
 * How amounts and dates are written. The pages are built with American numbers and take over the
 * visitor's own once they run, so the first render agrees with the markup.
 */
export function useFormat(currency = "NONE", format = "auto"): Formatter {
  const words = useLocale();
  const browser = useSyncExternalStore(
    never,
    () => navigator.language,
    () => "en-US",
  );
  // The digits 0 to 9, because the counts and years in the texts are written with them. Bengali has its own as well.
  const numbers = format === "browser" || (format === "auto" && words === "en") ? browser : format === "auto" ? `${words}-u-nu-latn` : format;
  return useMemo(() => makeFormatter(currency, numbers, words), [currency, numbers, words]);
}
