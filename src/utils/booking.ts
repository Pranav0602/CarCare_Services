/**
 * Booking draft validation, payload building, fulfillment rules, and a
 * duplicate-safe submitter. Pure core + injectable deps for testing.
 */

export type BookingServiceType = 'PACKAGE' | 'CUSTOM_DIAGNOSTIC';

export const CUSTOM_DIAGNOSTIC_MIN_DESCRIPTION = 10;

/** Garage fulfillment models. */
export type FulfillmentType = 'GARAGE_DROPOFF' | 'MOBILE_SERVICE';

/** Whether the selected fulfillment model requires a customer service address. */
export function fulfillmentRequiresCustomerAddress(fulfillmentType?: string | null): boolean {
  return fulfillmentType === 'MOBILE_SERVICE';
}

export interface BookingDraft {
  garageId?: string;
  vehicleId?: string;
  serviceType: BookingServiceType;
  servicePackage?: string;
  /** Custom diagnostic issue description (also sent as notes). */
  issueDescription?: string;
  notes?: string;
  issueImages: string[];
  scheduleDate?: string; // ISO 8601 UTC
  addressId?: string;
}

export type BookingField =
  | 'garageId'
  | 'vehicleId'
  | 'serviceType'
  | 'servicePackage'
  | 'issueDescription'
  | 'scheduleDate'
  | 'addressId';
export type BookingFieldErrors = Partial<Record<BookingField, string>>;

export interface BookingValidation {
  valid: boolean;
  errors: BookingFieldErrors;
}

export interface BookingValidationContext {
  fulfillmentType?: string | null;
  /** schedule is optional for booking, but if present must be valid + future */
  now?: number;
  scheduleRequired?: boolean;
}

export function validateBookingDraft(draft: BookingDraft, ctx?: BookingValidationContext): BookingValidation {
  const errors: BookingFieldErrors = {};
  if (!draft.garageId) errors.garageId = 'Choose a garage';
  if (!draft.vehicleId) errors.vehicleId = 'Choose a vehicle (add one if you have none)';

  if (draft.serviceType === 'PACKAGE') {
    if (!draft.servicePackage || draft.servicePackage.trim().length === 0) errors.servicePackage = 'Choose a service package';
  } else if (draft.serviceType === 'CUSTOM_DIAGNOSTIC') {
    const desc = (draft.issueDescription ?? draft.notes ?? '').trim();
    if (desc.length < CUSTOM_DIAGNOSTIC_MIN_DESCRIPTION) {
      errors.issueDescription = `Describe the issue in at least ${CUSTOM_DIAGNOSTIC_MIN_DESCRIPTION} characters`;
    }
  } else {
    errors.serviceType = 'Choose a service type';
  }

  // schedule optional; validate when present
  if (draft.scheduleDate !== undefined && draft.scheduleDate !== null && draft.scheduleDate !== '') {
    const t = new Date(draft.scheduleDate).getTime();
    if (Number.isNaN(t)) errors.scheduleDate = 'Choose a valid date and time';
    else if (t < (ctx?.now ?? Date.now())) errors.scheduleDate = 'Choose a time in the future';
  } else if (ctx?.scheduleRequired) {
    errors.scheduleDate = 'Choose a date and time';
  }

  if (fulfillmentRequiresCustomerAddress(ctx?.fulfillmentType)) {
    if (!draft.addressId) errors.addressId = 'Choose a service address';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

export interface CreateServiceRequestPayload {
  vehicleId: string;
  garageId: string;
  serviceType: BookingServiceType;
  servicePackage?: string;
  notes?: string;
  issueImages?: string[];
  scheduleDate?: string;
  addressId?: string;
}

export function buildServiceRequestPayload(draft: BookingDraft, ctx?: BookingValidationContext): CreateServiceRequestPayload {
  const isCustom = draft.serviceType === 'CUSTOM_DIAGNOSTIC';
  const issueDescription = (draft.issueDescription ?? '').trim();
  const notes = (draft.notes ?? '').trim();
  const payload: CreateServiceRequestPayload = {
    vehicleId: draft.vehicleId as string,
    garageId: draft.garageId as string,
    serviceType: draft.serviceType,
    issueImages: draft.issueImages.length ? draft.issueImages : undefined,
    scheduleDate: draft.scheduleDate || undefined,
  };
  if (isCustom) {
    payload.notes = issueDescription || notes || undefined;
  } else {
    payload.servicePackage = draft.servicePackage?.trim();
    if (notes) payload.notes = notes;
  }
  if (fulfillmentRequiresCustomerAddress(ctx?.fulfillmentType) && draft.addressId) payload.addressId = draft.addressId;
  return payload;
}

// ---------------------------------------------------------------- duplicate-safe submitter

export interface BookingSubmitterDeps {
  createRequest: (payload: CreateServiceRequestPayload, idempotencyKey?: string) => Promise<{ id: string }>;
  /** Upload pending photos, returning final URLs. Called once before create. */
  uploadPhotos?: (draft: BookingDraft) => Promise<string[]>;
  /** Stable key reused across retries of this submitter (server dedupes). */
  idempotencyKey?: string;
}

export type SubmitResult =
  | { ok: true; requestId: string }
  | { ok: false; error: string; code: 'invalid' | 'duplicate' | 'network' | 'unknown'; validation?: BookingValidation };

/**
 * Build a submitter that prevents duplicate submissions. A second `submit`
 * while one is in-flight returns `{ ok:false, code:'duplicate' }` and does NOT
 * call `createRequest` again. Draft is passed through untouched on error.
 */
export function createBookingSubmitter(deps: BookingSubmitterDeps, ctx?: BookingValidationContext) {
  let inFlight = false;
  return async function submit(draft: BookingDraft): Promise<SubmitResult> {
    if (inFlight) return { ok: false, error: 'Submission already in progress', code: 'duplicate' };
    const validation = validateBookingDraft(draft, ctx);
    if (!validation.valid) return { ok: false, error: 'Please fix the highlighted fields', code: 'invalid', validation };
    inFlight = true;
    try {
      let issueImages = draft.issueImages;
      if (deps.uploadPhotos) {
        try {
          const uploaded = await deps.uploadPhotos(draft);
          issueImages = uploaded.length ? uploaded : draft.issueImages;
        } catch (err) {
          // Photo upload failure is recoverable; draft retained by caller.
          return { ok: false, error: `Photo upload failed: ${(err as Error).message}. Your details are kept.`, code: 'network' };
        }
      }
      const payload = buildServiceRequestPayload({ ...draft, issueImages }, ctx);
      const created = await deps.createRequest(payload, deps.idempotencyKey);
      return { ok: true, requestId: created.id };
    } catch (err) {
      return { ok: false, error: (err as Error).message || 'Failed to create request', code: 'network' };
    } finally {
      inFlight = false;
    }
  };
}
