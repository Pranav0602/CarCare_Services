/**
 * Known price lookup for review. Returns a formatted string or null when the
 * garage hasn't published a price (quote caveat shown instead).
 */
import type { Garage } from '@/types';
import type { BookingServiceType } from '@/utils/booking';

export function findKnownPrice(garage: Garage | undefined, serviceType: BookingServiceType, servicePackage?: string): string | null {
  if (!garage || serviceType !== 'PACKAGE' || !servicePackage) return null;
  const match = garage.services?.find((s) => s.name === servicePackage && s.basePrice != null);
  if (!match || match.basePrice == null) return null;
  const num = Number(match.basePrice);
  if (!Number.isFinite(num)) return null;
  return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}
