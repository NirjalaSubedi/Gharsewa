const minBookingReference = 467856;
const maxBookingReference = 1679615;

export function isValidBookingReference(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= minBookingReference &&
    value <= maxBookingReference
  );
}

export function formatBookingReference(value: number): string {
  if (!isValidBookingReference(value)) {
    throw new RangeError('Booking reference number is outside the supported range.');
  }
  return value.toString(36).toUpperCase().padStart(4, '0');
}
