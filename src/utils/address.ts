/** Saved-address validation — pure, mirrors server Address DTO rules. */

export interface AddressInput {
  label?: string | null;
  recipientName?: string | null;
  phone?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  region?: string | null;
  postalCode?: string | null;
  country?: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
  deliveryInstructions?: string | null;
  isDefault?: boolean;
}

export type AddressField =
  | 'label'
  | 'recipientName'
  | 'phone'
  | 'addressLine1'
  | 'addressLine2'
  | 'city'
  | 'region'
  | 'postalCode'
  | 'country'
  | 'latitude'
  | 'longitude'
  | 'deliveryInstructions';
export type AddressFieldErrors = Partial<Record<AddressField, string>>;

export interface AddressValidation {
  valid: boolean;
  errors: AddressFieldErrors;
}

export const DEFAULT_COUNTRY = 'US';

export function validateAddressInput(input: AddressInput): AddressValidation {
  const errors: AddressFieldErrors = {};
  const line1 = (input.addressLine1 ?? '').trim();
  const city = (input.city ?? '').trim();
  if (!line1) errors.addressLine1 = 'Address line 1 is required';
  else if (line1.length > 255) errors.addressLine1 = 'Address line 1 is too long';
  if (!city) errors.city = 'City is required';
  else if (city.length > 100) errors.city = 'City is too long';
  if ((input.label ?? '').trim().length > 100) errors.label = 'Label is too long';
  if ((input.addressLine2 ?? '').trim().length > 255) errors.addressLine2 = 'Address line 2 is too long';
  if ((input.region ?? '').trim().length > 100) errors.region = 'Region is too long';
  if ((input.postalCode ?? '').trim().length > 20) errors.postalCode = 'Postal code is too long';
  if ((input.country ?? '').trim().length > 100) errors.country = 'Country is too long';
  if ((input.deliveryInstructions ?? '').trim().length > 1000) errors.deliveryInstructions = 'Delivery instructions are too long';

  // coordinates optional, but must be valid + paired
  const hasLat = input.latitude !== null && input.latitude !== undefined && `${input.latitude}`.trim() !== '';
  const hasLng = input.longitude !== null && input.longitude !== undefined && `${input.longitude}`.trim() !== '';
  if (hasLat !== hasLng) {
    if (!hasLat) errors.latitude = 'Latitude required when longitude is set';
    if (!hasLng) errors.longitude = 'Longitude required when latitude is set';
  }
  if (hasLat) {
    const lat = Number(input.latitude);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) errors.latitude = 'Latitude must be between -90 and 90';
  }
  if (hasLng) {
    const lng = Number(input.longitude);
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) errors.longitude = 'Longitude must be between -180 and 180';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}
