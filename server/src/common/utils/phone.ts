/**
 * Shared phone contract for the Car Care API.
 *
 * Supported format: Indian mobile numbers in E.164,
 * i.e. `+91` followed by a 10-digit number whose first digit is `6`–`9`.
 *  - Input may contain spaces, dashes, parentheses, dots, a leading `+91`,
 *    a `0` trunk prefix (`09876543210`), a `91` country prefix (`919876543210`),
 *    or a `0091` international access prefix.
 *  - A bare 10-digit number is assumed to be in the supported `+91` country.
 *
 * Keep this file in sync with the client copy at `src/utils/phone.ts`.
 */

export const SUPPORTED_COUNTRY_CODE = '+91';
export const SUPPORTED_COUNTRY_NAME = 'India';
export const PHONE_PLACEHOLDER = '98765 43210';
export const PHONE_EXAMPLE = '+919876543210';
/** Length of the phone digits without country code. */
export const NATIONAL_NUMBER_LENGTH = 10;
/** Max length of a raw phone string accepted on input. */
export const PHONE_MAX_LENGTH = 20;

/** Indian mobile in E.164: `+91` + 10 digits, first digit `6`–`9`. */
const INDIA_E164_REGEX = /^\+91[6-9]\d{9}$/;
/** Country code without `+`, used for prefix detection. */
const COUNTRY_DIGITS = '91';

/**
 * Normalize arbitrary user input to a canonical E.164-ish string.
 * Returns '' for empty input. Does NOT guarantee validity — pair with `isValidPhone`.
 */
export function normalizePhone(input: string | null | undefined): string {
  if (!input) return '';
  const raw = String(input).trim();
  if (raw === '') return '';

  // Strip formatting separators; keep leading '+'.
  let digits = raw.replace(/[^\d]/g, '');
  if (digits === '') return '';

  // Drop a leading `00` international access prefix.
  if (digits.startsWith('00')) digits = digits.slice(2);

  // Indian national formats.
  if (digits.length === NATIONAL_NUMBER_LENGTH) return `${SUPPORTED_COUNTRY_CODE}${digits}`;
  if (digits.length === NATIONAL_NUMBER_LENGTH + 1 && digits.startsWith('0')) return `${SUPPORTED_COUNTRY_CODE}${digits.slice(1)}`;
  if (digits.length === NATIONAL_NUMBER_LENGTH + COUNTRY_DIGITS.length && digits.startsWith(COUNTRY_DIGITS)) return `+${digits}`;

  // Otherwise keep E.164-style with `+`.
  return `+${digits}`;
}

/** Validate against the supported `+91XXXXXXXXXX` Indian-mobile format. */
export function isValidPhone(input: string | null | undefined): boolean {
  if (!input) return false;
  const normalized = normalizePhone(input);
  return INDIA_E164_REGEX.test(normalized);
}

/** Human-friendly display: `+91 XXXXX XXXXX`. Falls back to raw input. */
export function formatPhoneDisplay(input: string | null | undefined): string {
  const normalized = normalizePhone(input);
  const m = normalized.match(/^\+91(\d{5})(\d{5})$/);
  if (m) return `+91 ${m[1]} ${m[2]}`;
  return input ?? '';
}

/** Mask all but the last 4 digits for display. */
export function maskPhone(input: string | null | undefined): string {
  const normalized = normalizePhone(input);
  if (!normalized) return '';
  return `${normalized.slice(0, -4).replace(/\d/g, '•')}${normalized.slice(-4)}`;
}
