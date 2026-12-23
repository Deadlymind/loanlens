import type { MouseEvent } from "react";

/**
 * For buttons that add or delete something: the second half of a double click does nothing more. After a deletion the
 * next line stands under the pointer, and would be gone as well.
 */
export const once =
  (act: () => void) =>
  (event: MouseEvent): void => {
    if (event.detail < 2) act();
  };

/** The same for a button that sends a form. */
export const single = (event: MouseEvent): void => {
  if (event.detail > 1) event.preventDefault();
};
