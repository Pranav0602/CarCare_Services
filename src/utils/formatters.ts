export function formatMoney(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '₹0';
  const num = Number(value);
  if (Number.isNaN(num)) return '₹0';
  // Prototype formatINR: ₹ + en-IN grouping, no decimals for whole amounts.
  return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export function formatINR(value: number): string {
  return formatMoney(value);
}

/** Minimum priced value among service base prices (null when none priced). */
export function minServicePrice(services: { basePrice?: string | number | null }[] | null | undefined): number | null {
  if (!services?.length) return null;
  let min: number | null = null;
  for (const s of services) {
    if (s.basePrice == null || s.basePrice === '') continue;
    const n = Number(s.basePrice);
    if (Number.isFinite(n) && (min === null || n < min)) min = n;
  }
  return min;
}

export function formatPhone(value: string | null | undefined): string {
  if (!value) return '';
  return value.replace(/[^\d+]/g, '').replace(/^(\+\d{2})/, '$1 ');
}

export function formatDateTime(value: string | null | undefined, locale?: string): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(locale ?? undefined, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelative(value: string | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  const now = Date.now();
  const diffMs = now - d.getTime();
  const minutes = Math.max(0, Math.round(diffMs / 60000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return d.toLocaleDateString();
}

export function formatDistance(meters: number | null | undefined): string {
  if (meters == null) return '—';
  if (meters < 1000) return `${Math.max(1, Math.round(meters))} m`;
  if (meters < 10000) return `${(meters / 1000).toFixed(1)} km`;
  return `${Math.round(meters / 1000)} km`;
}

export function formatVehicleLabel(v: { make?: string | null; model?: string | null; year?: number | null } | undefined): string {
  if (!v) return 'Vehicle';
  const parts = [v.make, v.model].filter(Boolean);
  const year = v.year ? ` ${v.year}` : '';
  return parts.length ? `${parts.join(' ')}${year}` : 'Vehicle';
}

export function formatVehicleName(v: { licensePlate?: string | null; vin?: string | null } | undefined): string {
  if (!v) return '';
  return v.licensePlate || v.vin || '—';
}

export function ratingLabel(rating: number | null | undefined, count?: number | null): string {
  if (rating == null) return count ? `${count} reviews` : 'No reviews';
  if (count != null && count > 0) return `${rating.toFixed(1)} (${count})`;
  return rating.toFixed(1);
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(Math.max(n, min), max);
}
