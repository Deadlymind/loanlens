"use client";
import { useSyncExternalStore } from "react";

const query = "(max-width: 639px)";
const subscribe = (tell: () => void) => {
  const media = window.matchMedia(query);
  media.addEventListener("change", tell);
  return () => media.removeEventListener("change", tell);
};

/** A phone held upright. Only for what a style sheet cannot do, such as the order of the columns of a table. */
export const useNarrow = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
