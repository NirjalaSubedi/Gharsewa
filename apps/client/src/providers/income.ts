import type { ProviderBooking } from './types.js';

export function getBookingAmount(value: string | null): number | null {
  if (value === null) return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}

export function getCompletedIncomeTotal(bookings: readonly ProviderBooking[]): number {
  return bookings.reduce((total, booking) => {
    if (booking.status !== 'completed') return total;
    return total + (getBookingAmount(booking.budget) ?? 0);
  }, 0);
}

export function formatIncome(amount: number): string {
  return `रू ${amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}
