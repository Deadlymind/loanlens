import { type Frequency } from "./dates";
import { annuityFactor, periodicRate, type Compounding, type RepaymentType } from "./engine";
import { roundHalfUp } from "./money";

/**
 * The payment that the "solve for" modes aim at, per unit of principal:
 * - standard: the level payment
 * - interest-only: the level payment once the interest-only period ends
 * - fixed principal: the first (largest) payment
 */
export function paymentFactor(i: number, periods: number, type: RepaymentType, io: number): number {
  if (type === "fixedPrincipal") return 1 / periods + i;
  if (type === "interestOnly") return annuityFactor(i, Math.max(1, periods - io));
  return annuityFactor(i, periods);
}

export function targetPaymentFor(principal: number, i: number, periods: number, type: RepaymentType, io: number): number {
  if (type === "fixedPrincipal") return roundHalfUp(principal / periods) + roundHalfUp(principal * i);
  return roundHalfUp(principal * paymentFactor(i, periods, type, io));
}

/**
 * What `payment` repays in `periods` payments: the formula turned round, to the cent. Because payments are rounded,
 * a few cents more would lead to the same payment, but then the last one would have to make good for them:
 * twelve payments of 150.00 without interest repay 1,800.00 and not 1,800.05.
 */
export function solveAmount(payment: number, i: number, periods: number, type: RepaymentType, io: number): number {
  let principal = Math.max(0, roundHalfUp(payment / paymentFactor(i, periods, type, io)));
  // Above 2^53 taking 1 away no longer changes the number, so the loop below would never end.
  if (!Number.isSafeInteger(principal + 1)) return principal;
  while (principal > 0 && targetPaymentFor(principal, i, periods, type, io) > payment) principal--;
  return principal;
}

/**
 * The smallest number of payments that repays `principal` when each payment is `payment`.
 * Returns null when the payment never clears the loan (it does not even cover the interest).
 *
 * It is the exact inverse of the payment as it is shown, rounded to whole minor units: 200,000 at 6%
 * over 360 months costs 1,199.10 a month, and 1,199.10 a month takes 360 months, not 361.
 */
export function solveTerm(principal: number, payment: number, i: number, type: RepaymentType, io: number, maxPeriods: number): number | null {
  if (payment <= 0 || principal <= 0) return null;
  let amortizing: number;
  if (type === "fixedPrincipal") {
    const room = payment - principal * i;
    if (room <= 0) return null;
    amortizing = Math.ceil(principal / room - 1e-9);
  } else if (i === 0) amortizing = Math.ceil(principal / payment - 1e-9);
  else {
    if (payment <= principal * i) return null;
    amortizing = Math.ceil(-Math.log1p(-(principal * i) / payment) / Math.log1p(i) - 1e-9);
  }
  let periods = Math.max(1, amortizing) + (type === "interestOnly" ? io : 0);
  const least = type === "interestOnly" ? io + 1 : 1;
  while (periods > least && targetPaymentFor(principal, i, periods - 1, type, io) <= payment) periods--;
  return periods > maxPeriods ? null : periods;
}

/**
 * The annual rate (percent) at which `principal` over `periods` payments needs exactly `payment`.
 * Found by bisection, since the rate cannot be isolated algebraically. Returns null when no rate
 * between 0% and 200% fits.
 */
export function solveRate(
  principal: number,
  payment: number,
  periods: number,
  frequency: Frequency,
  compounding: Compounding,
  type: RepaymentType,
  io: number,
): number | null {
  const paymentAt = (annual: number) => principal * paymentFactor(periodicRate(annual, frequency, compounding), periods, type, io);
  if (paymentAt(0) > payment + 0.5) return null;
  if (paymentAt(200) < payment) return null;
  let low = 0;
  let high = 200;
  for (let step = 0; step < 100; step++) {
    const mid = (low + high) / 2;
    if (paymentAt(mid) < payment) low = mid;
    else high = mid;
  }
  return Math.round(((low + high) / 2) * 1e5) / 1e5;
}
