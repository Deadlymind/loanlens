/**
 * Money helpers.
 *
 * Every amount inside the engine is a whole number of minor units (cents for USD, yen for JPY,
 * fils for KWD). Balances are only ever changed by adding and subtracting those whole numbers,
 * so rounding errors cannot build up over a schedule.
 *
 * Rounding rule: whenever a calculation produces a fraction of a minor unit (interest for a
 * period, a level payment), it is rounded half up to the nearest minor unit.
 */

/** Guards against binary noise such as 61.499999999999993 standing in for 61.5. */
const NOISE = 1e-7;

/** Round to the nearest whole number, halves away from zero. */
export function roundHalfUp(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? -Math.floor(-value + 0.5 + NOISE) : Math.floor(value + 0.5 + NOISE);
}

/** Convert an amount in major units (dollars) to whole minor units (cents). */
export function toMinor(major: number, digits: number): number {
  if (!Number.isFinite(major)) return 0;
  return roundHalfUp(major * 10 ** digits);
}

/** Convert whole minor units back to major units for display and export. */
export function fromMinor(minor: number, digits: number): number {
  return minor / 10 ** digits;
}

/** A plain decimal string with a point, for CSV: 119910 with 2 digits is "1199.10". */
export function minorToPlain(minor: number, digits: number): string {
  const negative = minor < 0;
  const whole = Math.abs(Math.round(minor)).toString().padStart(digits + 1, "0");
  const text = digits === 0 ? whole : `${whole.slice(0, -digits)}.${whole.slice(-digits)}`;
  return negative ? `-${text}` : text;
}
