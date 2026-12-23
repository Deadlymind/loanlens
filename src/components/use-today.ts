"use client";
import { useSyncExternalStore } from "react";
import { todayIso } from "@/lib/loan/dates";

const never = () => () => undefined;
const unknown = () => "";

/** Today, or "" while the page is built and first drawn: a built page would carry the wrong day. */
export const useToday = (): string => useSyncExternalStore(never, todayIso, unknown);
