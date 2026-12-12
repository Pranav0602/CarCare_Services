/**
 * Vehicle input validation — pure, shared by VehicleForm, onboarding,
 * and booking inline-add. Field-level errors; entered data is never cleared on failure.
 */

export const VEHICLE_MIN_YEAR = 1950;
export const vehicleMaxYear = () => new Date().getFullYear() + 1;
export const VEHICLE_MILEAGE_MAX = 5_000_000;
export const VIN_MIN_LENGTH = 11;
export const VIN_MAX_LENGTH = 17;

export interface VehicleInput {
  make?: string | null;
  model?: string | null;
  year?: number | string | null;
  licensePlate?: string | null;
  fuelType?: string | null;
  vin?: string | null;
  mileage?: number | string | null;
}

export type VehicleField = 'make' | 'model' | 'year' | 'licensePlate' | 'fuelType' | 'vin' | 'mileage';
export type VehicleFieldErrors = Partial<Record<VehicleField, string>>;

export interface VehicleValidation {
  valid: boolean;
  errors: VehicleFieldErrors;
  /** Normalized payload ready to send to the API when valid. */
  normalized?: {
    make: string;
    model: string;
    year: number;
    licensePlate?: string;
    fuelType?: string;
    vin?: string;
    mileage?: number;
  };
}

export const FUEL_TYPES = ['Petrol', 'Diesel', 'Electric', 'Hybrid', 'Plug-in Hybrid', 'LPG', 'Other'] as const;

export function validateVehicleInput(input: VehicleInput): VehicleValidation {
  const errors: VehicleFieldErrors = {};

  const make = (input.make ?? '').toString().trim();
  const model = (input.model ?? '').toString().trim();
  if (!make) errors.make = 'Make is required';
  else if (make.length > 100) errors.make = 'Make is too long';
  if (!model) errors.model = 'Model is required';
  else if (model.length > 100) errors.model = 'Model is too long';

  // year (required identifying field; numeric range)
  let year: number | undefined;
  if (input.year === null || input.year === undefined || `${input.year}`.trim() === '') {
    errors.year = 'Year is required';
  } else {
    const raw = typeof input.year === 'number' ? input.year : Number(`${input.year}`.trim());
    if (!Number.isFinite(raw) || !Number.isInteger(raw)) errors.year = 'Year must be a whole number';
    else if (raw < VEHICLE_MIN_YEAR) errors.year = `Year must be ${VEHICLE_MIN_YEAR} or later`;
    else if (raw > vehicleMaxYear()) errors.year = `Year must be ${vehicleMaxYear()} or earlier`;
    else year = raw;
  }

  const licensePlate = (input.licensePlate ?? '').toString().trim();
  if (licensePlate.length > 20) errors.licensePlate = 'License plate is too long';

  const fuelType = (input.fuelType ?? '').toString().trim();
  if (fuelType.length > 20) errors.fuelType = 'Fuel type is too long';

  const vin = (input.vin ?? '').toString().trim().toUpperCase();
  if (vin) {
    if (vin.length < VIN_MIN_LENGTH || vin.length > VIN_MAX_LENGTH) errors.vin = `VIN must be ${VIN_MIN_LENGTH}-${VIN_MAX_LENGTH} characters`;
    else if (!/^[A-HJ-NPR-Z0-9]+$/.test(vin)) errors.vin = 'VIN has invalid characters (no I, O, Q)';
  }

  let mileage: number | undefined;
  if (input.mileage === null || input.mileage === undefined || `${input.mileage}`.trim() === '') {
    mileage = undefined;
  } else {
    const raw = typeof input.mileage === 'number' ? input.mileage : Number(`${input.mileage}`.trim());
    if (!Number.isFinite(raw) || !Number.isInteger(raw)) errors.mileage = 'Mileage must be a whole number';
    else if (raw < 0) errors.mileage = 'Mileage cannot be negative';
    else if (raw > VEHICLE_MILEAGE_MAX) errors.mileage = 'Mileage is too large';
    else mileage = raw;
  }

  const valid = Object.keys(errors).length === 0;
  return {
    valid,
    errors,
    normalized: valid
      ? {
          make,
          model,
          year: year as number,
          licensePlate: licensePlate || undefined,
          fuelType: fuelType || undefined,
          vin: vin || undefined,
          mileage,
        }
      : undefined,
  };
}
