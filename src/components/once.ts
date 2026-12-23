import type { MouseEvent } from "react";

/** For buttons that add something: the second half of a double click adds nothing more. */
export const once =
  (act: () => void) =>
  (event: MouseEvent): void => {
    if (event.detail < 2) act();
  };
