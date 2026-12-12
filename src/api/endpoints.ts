import { apiGet, apiPost, apiPatch, apiDelete, apiPut, apiBase } from './client';
import type {
  AuthTokens,
  Garage,
  GarageService,
  Vehicle,
  Quote,
  Review,
  ServiceMessage,
  ServiceStageName,
  CustomerProfile,
  CustomerAddress,
  CreateAddressInput,
} from '@/types';

// ---------------------------------------------------------------- auth
// Unauthenticated endpoints always skip sending/refreshing a stored token.
export const authApi = {
  requestOtp: (phone: string) => apiPost<{ ok: boolean; message: string }>('/auth/request-otp', { phone }, { skipAuth: true }),
  verifyOtp: (phone: string, code: string) => apiPost<AuthTokens>('/auth/verify-otp', { phone, code }, { skipAuth: true }),
  login: (phone: string, password?: string) => apiPost<AuthTokens>('/auth/login', { phone, password }, { skipAuth: true }),
  refresh: (refreshToken: string) => apiPost<AuthTokens>('/auth/refresh', { refreshToken }, { skipAuth: true }),
  me: () => apiGet<{ user: CustomerProfile; role: string; onboardingComplete?: boolean }>('/auth/me'),
  revoke: () => apiPost('/auth/revoke'),
};

// ---------------------------------------------------------------- garages
export const garagesApi = {
  searchNearby: (params: {
    latitude: number;
    longitude: number;
    radiusMeters?: number;
    limit?: number;
    offset?: number;
    category?: string;
    serviceId?: string;
    minRating?: number;
    available?: boolean;
  }) => {
    const q = new URLSearchParams();
    q.set('latitude', String(params.latitude));
    q.set('longitude', String(params.longitude));
    if (params.radiusMeters !== undefined) q.set('radius', String(params.radiusMeters));
    if (params.limit !== undefined) q.set('limit', String(params.limit));
    if (params.offset !== undefined) q.set('offset', String(params.offset));
    if (params.category) q.set('category', params.category);
    if (params.serviceId) q.set('serviceId', params.serviceId);
    if (params.minRating !== undefined) q.set('minRating', String(params.minRating));
    if (params.available !== undefined) q.set('available', String(params.available));
    return apiGet<Garage[]>(`/garages?${q.toString()}`);
  },
  getGarage: (id: string) => apiGet<{ garage: Garage; services: GarageService[] }>(`/garages/${id}`),
  listServices: (garageId: string) => apiGet<GarageService[]>(`/garages/${garageId}/services`),
};

// ---------------------------------------------------------------- customers
export const customersApi = {
  /** Load the current customer profile from the server (verified phone, name, saved addresses). */
  me: () => apiGet<CustomerProfile>('/customers/me'),
  /** Update profile fields; persists server-side. Returns updated profile. */
  update: (data: { fullName?: string; email?: string; avatarUrl?: string }) => apiPut<CustomerProfile>('/customers/me', data),
  registerDevice: (deviceToken: string) => apiPost('/customers/me/devices', { deviceToken }),
};

// ---------------------------------------------------------------- saved addresses
export const addressesApi = {
  list: () => apiGet<CustomerAddress[]>('/addresses'),
  get: (id: string) => apiGet<CustomerAddress>(`/addresses/${id}`),
  create: (data: CreateAddressInput) => apiPost<CustomerAddress>('/addresses', data),
  update: (id: string, data: Partial<CreateAddressInput>) => apiPatch<CustomerAddress>(`/addresses/${id}`, data),
  remove: (id: string) => apiDelete(`/addresses/${id}`).then(() => undefined),
  setDefault: (id: string) => apiPost<CustomerAddress>(`/addresses/${id}/default`),
};

// ---------------------------------------------------------------- vehicles
export interface CreateVehicleInput {
  make: string;
  model: string;
  year: number;
  licensePlate?: string;
  fuelType?: string;
  vin?: string;
  mileage?: number;
}

export const vehiclesApi = {
  list: () => apiGet<Vehicle[]>('/vehicles'),
  get: (id: string) => apiGet<Vehicle>(`/vehicles/${id}`),
  create: (data: CreateVehicleInput) => apiPost<Vehicle>('/vehicles', data),
  update: (id: string, data: Partial<CreateVehicleInput>) => apiPut<Vehicle>(`/vehicles/${id}`, data),
  delete: (id: string) => apiDelete(`/vehicles/${id}`).then(() => undefined),
};

// ---------------------------------------------------------------- service requests
export interface QuoteItemInput {
  description: string;
  qty?: number;
  unitPrice?: number;
}

export interface SendQuoteBody {
  items: QuoteItemInput[];
  tax?: number;
  total?: number;
}

export const serviceRequestsApi = {
  list: (filters?: { status?: string; limit?: number; offset?: number }) => {
    const q = new URLSearchParams();
    if (filters?.status) q.set('status', filters.status);
    if (filters?.limit !== undefined) q.set('limit', String(filters.limit));
    if (filters?.offset !== undefined) q.set('offset', String(filters.offset));
    const suffix = q.toString() ? `?${q.toString()}` : '';
    return apiGet<import('@/types').ServiceRequestWithGarage[]>(`/service-requests${suffix}`);
  },
  get: (id: string) => apiGet<import('@/types').ServiceRequestWithGarage>(`/service-requests/${id}`),
  create: (data: {
    vehicleId: string;
    garageId: string;
    serviceType?: 'PACKAGE' | 'CUSTOM_DIAGNOSTIC';
    servicePackage?: string;
    notes?: string;
    issueImages?: string[];
    /** ISO 8601 timestamp. */
    scheduleDate?: string;
    /** Saved address for MOBILE_SERVICE fulfillment. */
    addressId?: string;
    totalAmount?: number;
  }) => apiPost<import('@/types').ServiceRequestWithGarage>('/service-requests', data),
  // garage endpoints
  accept: (id: string) => apiPost<import('@/types').ServiceRequestWithGarage>(`/service-requests/${id}/accept`),
  sendQuote: (id: string, body: SendQuoteBody) => apiPost<Quote>(`/service-requests/${id}/send-quote`, body),
  updateQuoteItems: (id: string, items: QuoteItemInput[]) =>
    apiPost<Quote>(`/service-requests/${id}/quotes/negotiate`, { items }),
  // customer endpoints
  approveQuote: (id: string) => apiPost<import('@/types').ServiceRequestWithGarage>(`/service-requests/${id}/approve-quote`),
  rejectQuote: (id: string) => apiPost<import('@/types').ServiceRequestWithGarage>(`/service-requests/${id}/reject-quote`),
  cancel: (id: string, reason?: string) => apiPost<import('@/types').ServiceRequestWithGarage>(`/service-requests/${id}/cancel`, { reason }),
  // garage status stages
  markStage: (id: string, dto: { stage: ServiceStageName; remarks?: string; mediaUrls?: string[] }) =>
    apiPost<import('@/types').ServiceRequestWithGarage>(`/service-requests/${id}/stages`, dto),
  // messages
  listMessages: (id: string) => apiGet<ServiceMessage[]>(`/service-requests/${id}/messages`),
  postMessage: (id: string, dto: { content: string; mediaUrls?: string[] }) =>
    apiPost<ServiceMessage>(`/service-requests/${id}/messages`, dto),
};

// ---------------------------------------------------------------- quotes
export const quotesApi = {
  getByRequest: (requestId: string) => apiGet<Quote[]>(`/service-requests/${requestId}/quotes`),
  update: (quoteId: string, dto: { items?: QuoteItemInput[]; tax?: number; total?: number }) =>
    apiPatch<Quote>(`/quotes/${quoteId}`, dto),
};

// ---------------------------------------------------------------- reviews
export const reviewsApi = {
  listByGarage: (garageId: string, page = 1, limit = 10) =>
    apiGet<{ reviews: Review[]; ratingAvg: string | null; totalReviews: number }>(`/reviews/garages/${garageId}?page=${page}&limit=${limit}`),
  create: (dto: { serviceRequestId: string; rating: number; comment?: string }) => apiPost<Review>('/reviews', dto),
};

// ---------------------------------------------------------------- uploads
export const uploadsApi = {
  presigned: (dto: { type: 'issue-images' | 'garage-media' | 'avatar' | 'invoice' | 'customer-photo'; contextId?: string; count?: number; mimeType?: string }) =>
    apiPost<{ urls: string[] }>('/uploads/presigned', dto),
};

export const baseUrl = apiBase();
