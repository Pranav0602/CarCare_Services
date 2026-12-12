/**
 * Schedule (appointment time) validation + serialization.
 * Submits a valid ISO 8601 timestamp consistent with server expectations
 * (`scheduleDate` timestamp). Client picker produces a JS Date; we validate
 * and serialize to UTC ISO string.
 */

export interface ScheduleValidation {
  valid: boolean;
  /** Canonical ISO 8601 UTC timestamp when valid. */
  iso?: string;
  error?: string;
}

export const MIN_SCHEDULE_MINUTES_AHEAD = 5;

export function isValidDate(d: Date): boolean {
  return d instanceof Date && !Number.isNaN(d.getTime());
}

/**
 * Validate a chosen schedule timestamp.
 * @param value Date, ISO string, or epoch ms.
 * @param now reference time for "not in the past" checks (defaults to Date.now()).
 * @param requireFuture when true, reject times in the past / too soon.
 */
export function validateSchedule(
  value: Date | string | number | null | undefined,
  opts?: { now?: number; requireFuture?: boolean; minMinutesAhead?: number },
): ScheduleValidation {
  if (value === null || value === undefined || value === '') {
    return { valid: false, error: 'Choose a date and time' };
  }
  const d = value instanceof Date ? value : new Date(value);
  if (!isValidDate(d)) return { valid: false, error: 'Choose a valid date and time' };
  const requireFuture = opts?.requireFuture ?? true;
  if (requireFuture) {
    const now = opts?.now ?? Date.now();
    const minAheadMs = (opts?.minMinutesAhead ?? MIN_SCHEDULE_MINUTES_AHEAD) * 60_000;
    if (d.getTime() < now + minAheadMs) {
      return { valid: false, error: `Choose a time at least ${opts?.minMinutesAhead ?? MIN_SCHEDULE_MINUTES_AHEAD} minutes from now` };
    }
  }
  return { valid: true, iso: d.toISOString() };
}

/** Serialize a valid schedule to the canonical ISO string the server expects. */
export function serializeSchedule(value: Date | string | number): string {
  const d = value instanceof Date ? value : new Date(value);
  if (!isValidDate(d)) throw new Error('Cannot serialize invalid schedule');
  return d.toISOString();
}

/** Default schedule suggestion: next hour on a 15-minute boundary. */
export function defaultScheduleSuggestion(now = new Date()): Date {
  const d = new Date(now.getTime());
  d.setMinutes(0, 0, 0);
  d.setHours(d.getHours() + 1);
  return d;
}
