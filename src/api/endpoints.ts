import { apiGet, apiPost, apiPatch, apiDelete, apiPut, apiBase } from './client';
import { idempotencyHeaders } from '@/utils/idempotency';
import type { GeoAddressResult } from '@/utils/geo';
import type {
  AuthTokens,
  Garage,
  GarageService,
  GarageSummary,
  Vehicle,
  Quote,
  Review,
  ServiceMessage,
  ServiceStageName,
  CustomerProfile,
  CustomerAddress,
  CreateAddressInput,
  MeResponse,
  TrackingLog,
  GarageDashboard,
  AdminDashboard,
  AuditLog,
  PlatformSettings,
  ServiceCatalogItem,
} from '@/types';

// ---------------------------------------------------------------- auth
export const authApi = {
  requestOtp: (phone: string) => apiPost<{ ok: boolean; message: string }>('/auth/request-otp', { phone }, { skipAuth: true }),
  verifyOtp: (phone: string, code: string, role?: 'CUSTOMER') =>
    apiPost<AuthTokens>('/auth/verify-otp', role ? { phone, code, role } : { phone, code }, { skipAuth: true }),
  garageRequestOtp: (phone: string) => apiPost<{ ok: boolean; message: string }>('/auth/garage/request-otp', { phone }, { skipAuth: true }),
  garageRegisterOrLogin: (phone: string, code: string) =>
    apiPost<AuthTokens>('/auth/garage/register-or-login', { phone, code }, { skipAuth: true }),
  login: (identifier: string, password?: string) =>
    apiPost<AuthTokens>('/auth/login', { identifier, phone: identifier, password }, { skipAuth: true }),
  adminLogin: (identifier: string, password: string) =>
    apiPost<AuthTokens>('/auth/admin/login', { identifier, password }, { skipAuth: true }),
  refresh: (refreshToken: string) => apiPost<AuthTokens>('/auth/refresh', { refreshToken }, { skipAuth: true }),
  me: () => apiGet<MeResponse>('/auth/me'),
  setPassword: (password: string) => apiPost<{ ok: boolean }>('/auth/set-password', { password }),
  changePassword: (currentPassword: string, newPassword: string) =>
    apiPost<AuthTokens>('/auth/change-password', { currentPassword, newPassword }),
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
  mine: () => apiGet<Garage[]>('/garages/mine'),
  create: (data: Record<string, unknown>) => apiPost<Garage>('/garages', data),
  update: (id: string, data: Record<string, unknown>) => apiPatch<Garage>(`/garages/${id}`, data),
  submitVerification: (id: string, data?: { verificationDocs?: string[]; businessLicenseUrl?: string }) =>
    apiPost<Garage>(`/garages/${id}/submit-verification`, data ?? {}),
  dashboard: (id: string) => apiGet<GarageDashboard>(`/garages/${id}/dashboard`),
};

// ---------------------------------------------------------------- geo (server proxy → on-device fallback in the picker hook)
export const geoApi = {
  geocode: (query: string) => apiGet<GeoAddressResult[]>(`/geo/geocode?q=${encodeURIComponent(query)}`),
  reverse: (latitude: number, longitude: number) =>
    apiGet<GeoAddressResult[]>(`/geo/reverse?latitude=${latitude}&longitude=${longitude}`),
};

// ---------------------------------------------------------------- customers
export const customersApi = {
  me: () => apiGet<CustomerProfile>('/customers/me'),
  update: (data: { fullName?: string; email?: string; avatarUrl?: string }) => apiPut<CustomerProfile>('/customers/me', data),
  registerDevice: (deviceToken: string) => apiPost('/customers/me/devices', { deviceToken }),
};

export const notificationsApi = {
  registerDevice: (deviceToken: string) => apiPost('/notifications/devices', { deviceToken }),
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
  notes?: string;
  validUntil?: string;
}

function qs(params: Record<string, string | number | boolean | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : '';
}

export const serviceRequestsApi = {
  list: (filters?: { status?: string; limit?: number; offset?: number }) =>
    apiGet<import('@/types').ServiceRequestWithGarage[]>(`/service-requests${qs({ status: filters?.status, limit: filters?.limit, offset: filters?.offset })}`),
  get: (id: string) => apiGet<import('@/types').ServiceRequestWithGarage>(`/service-requests/${id}`),
  create: (data: {
    vehicleId: string;
    garageId: string;
    serviceType?: 'PACKAGE' | 'CUSTOM_DIAGNOSTIC';
    servicePackage?: string;
    notes?: string;
    issueImages?: string[];
    scheduleDate?: string;
    addressId?: string;
    totalAmount?: number;
  }, idempotencyKey?: string) => apiPost<import('@/types').ServiceRequestWithGarage>('/service-requests', data, idempotencyHeaders(idempotencyKey)),
  accept: (id: string) => apiPost<import('@/types').ServiceRequestWithGarage>(`/service-requests/${id}/accept`),
  sendQuote: (id: string, body: SendQuoteBody) => apiPost<Quote>(`/service-requests/${id}/send-quote`, body),
  updateQuoteItems: (id: string, items: QuoteItemInput[], opts?: { tax?: number; notes?: string; validUntil?: string }) =>
    apiPost<Quote>(`/service-requests/${id}/quotes/negotiate`, { items, ...(opts ?? {}) }),
  proposeQuote: (id: string, dto: { items?: QuoteItemInput[]; notes?: string }) =>
    apiPost<Quote>(`/service-requests/${id}/quotes/propose`, dto),
  approveQuote: (id: string, idempotencyKey?: string) =>
    apiPost<import('@/types').ServiceRequestWithGarage>(`/service-requests/${id}/approve-quote`, undefined, idempotencyHeaders(idempotencyKey)),
  rejectQuote: (id: string, reason?: string, idempotencyKey?: string) =>
    apiPost<import('@/types').ServiceRequestWithGarage>(`/service-requests/${id}/reject-quote`, reason ? { reason } : {}, idempotencyHeaders(idempotencyKey)),
  cancel: (id: string, reason?: string) => apiPost<import('@/types').ServiceRequestWithGarage>(`/service-requests/${id}/cancel`, { reason }),
  garageCancel: (id: string, reason: string) =>
    apiPost<import('@/types').ServiceRequestWithGarage>(`/service-requests/${id}/garage-cancel`, { reason }),
  markStage: (id: string, dto: { stage: ServiceStageName; remarks?: string; mediaUrls?: string[] }, idempotencyKey?: string) =>
    apiPost<import('@/types').ServiceRequestWithGarage>(`/service-requests/${id}/stages`, dto, idempotencyHeaders(idempotencyKey)),
  listMessages: (id: string) => apiGet<ServiceMessage[]>(`/service-requests/${id}/messages`),
  postMessage: (id: string, dto: { content: string; mediaUrls?: string[] }) =>
    apiPost<ServiceMessage>(`/service-requests/${id}/messages`, dto),
  trackingLogs: (id: string) => apiGet<TrackingLog[]>(`/service-requests/${id}/tracking-logs`),
  // garage owner workspace
  listForGarage: (filters?: { garageId?: string; status?: string; serviceType?: string; dateFrom?: string; dateTo?: string; search?: string; limit?: number; offset?: number }) =>
    apiGet<any[]>(`/service-requests/garage${qs({ garageId: filters?.garageId, status: filters?.status, serviceType: filters?.serviceType, dateFrom: filters?.dateFrom, dateTo: filters?.dateTo, search: filters?.search, limit: filters?.limit, offset: filters?.offset })}`),
  getForGarage: (id: string) => apiGet<any>(`/service-requests/garage/${id}`),
};

// ---------------------------------------------------------------- quotes
export const quotesApi = {
  getByRequest: (requestId: string) => apiGet<Quote[]>(`/service-requests/${requestId}/quotes`),
  update: (quoteId: string, dto: { items?: QuoteItemInput[]; tax?: number; total?: number; notes?: string; validUntil?: string }) =>
    apiPatch<Quote>(`/quotes/${quoteId}`, dto),
};

// ---------------------------------------------------------------- reviews
export const reviewsApi = {
  listByGarage: (garageId: string, page = 1, limit = 10) =>
    apiGet<{ reviews: Review[]; ratingAvg: string | null; totalReviews: number }>(`/reviews/garages/${garageId}?page=${page}&limit=${limit}`),
  create: (dto: { serviceRequestId: string; rating: number; comment?: string }) => apiPost<Review>('/reviews', dto),
  update: (id: string, dto: { rating?: number; comment?: string }) => apiPatch<Review>(`/reviews/${id}`, dto),
  remove: (id: string) => apiDelete(`/reviews/${id}`).then(() => undefined),
  reply: (id: string, reply: string) => apiPost<Review>(`/reviews/${id}/reply`, { reply }),
};

// ---------------------------------------------------------------- uploads
export type UploadKind = 'issue-images' | 'garage-media' | 'avatar' | 'invoice' | 'customer-photo' | 'verification-doc';
export const uploadsApi = {
  presigned: (dto: { type: UploadKind; contextId?: string; count?: number; mimeType?: string }) =>
    apiPost<{ urls: string[] }>('/uploads/presigned', dto),
};

// ---------------------------------------------------------------- garage services (owner)
export const garageServicesApi = {
  catalog: () => apiGet<ServiceCatalogItem[]>('/services/catalog'),
  listForGarage: (garageId: string) => apiGet<GarageService[]>(`/services/garage/${garageId}`),
  create: (garageId: string, data: { name: string; serviceId?: string; category?: string; basePrice?: number; estimatedDurationMins?: number; isAvailable?: boolean; iconUrl?: string }) =>
    apiPost<GarageService>(`/services/garage/${garageId}`, data),
  update: (garageId: string, serviceId: string, data: Record<string, unknown>) =>
    apiPut<GarageService>(`/services/garage/${garageId}/${serviceId}`, data),
  remove: (garageId: string, serviceId: string) => apiDelete(`/services/garage/${garageId}/${serviceId}`).then(() => undefined),
};

export const garageOwnerApi = {
  myGarages: () => garagesApi.mine(),
  createGarage: (data: Record<string, unknown>) => garagesApi.create(data),
  updateGarage: (id: string, data: Record<string, unknown>) => garagesApi.update(id, data),
  submitVerification: (id: string, data?: { verificationDocs?: string[]; businessLicenseUrl?: string }) => garagesApi.submitVerification(id, data),
  dashboard: (id: string) => garagesApi.dashboard(id),
  jobs: (filters?: Parameters<typeof serviceRequestsApi.listForGarage>[0]) => serviceRequestsApi.listForGarage(filters),
  job: (id: string) => serviceRequestsApi.getForGarage(id),
  accept: (id: string) => serviceRequestsApi.accept(id),
  sendQuote: (id: string, body: SendQuoteBody) => serviceRequestsApi.sendQuote(id, body),
  negotiateQuote: (id: string, items: QuoteItemInput[], opts?: { tax?: number; notes?: string; validUntil?: string }) => serviceRequestsApi.updateQuoteItems(id, items, opts),
  markStage: (id: string, dto: { stage: ServiceStageName; remarks?: string; mediaUrls?: string[] }) => serviceRequestsApi.markStage(id, dto),
  garageCancel: (id: string, reason: string) => serviceRequestsApi.garageCancel(id, reason),
  services: (garageId: string) => garageServicesApi.listForGarage(garageId),
  catalog: () => garageServicesApi.catalog(),
  createService: (garageId: string, data: Parameters<typeof garageServicesApi.create>[1]) => garageServicesApi.create(garageId, data),
  updateService: (garageId: string, serviceId: string, data: Record<string, unknown>) => garageServicesApi.update(garageId, serviceId, data),
  deleteService: (garageId: string, serviceId: string) => garageServicesApi.remove(garageId, serviceId),
  replyReview: (reviewId: string, reply: string) => reviewsApi.reply(reviewId, reply),
  setPassword: (password: string) => authApi.setPassword(password),
};

// ---------------------------------------------------------------- admin
export const adminApi = {
  dashboard: () => apiGet<AdminDashboard>('/admin/dashboard'),
  garages: (filters?: { verificationStatus?: string; isAcceptingOrders?: boolean; city?: string; search?: string; limit?: number; offset?: number }) =>
    apiGet<{ garages: Garage[]; total: number }>(`/admin/garages${qs({ verificationStatus: filters?.verificationStatus, isAcceptingOrders: filters?.isAcceptingOrders, city: filters?.city, search: filters?.search, limit: filters?.limit, offset: filters?.offset })}`),
  garage: (id: string) => apiGet<any>(`/admin/garages/${id}`),
  verifyGarage: (id: string, dto: { action: 'APPROVE' | 'REJECT' | 'SUSPEND'; reason?: string }) => apiPost<Garage>(`/admin/garages/${id}/verify`, dto),
  patchGarage: (id: string, dto: { commissionRate?: number; fulfillmentType?: string; isAcceptingOrders?: boolean; ownerId?: string }) => apiPatch<Garage>(`/admin/garages/${id}`, dto),
  users: (filters?: { role?: string; accountStatus?: string; search?: string; limit?: number; offset?: number }) =>
    apiGet<{ users: CustomerProfile[]; total: number }>(`/admin/users${qs({ role: filters?.role, accountStatus: filters?.accountStatus, search: filters?.search, limit: filters?.limit, offset: filters?.offset })}`),
  user: (id: string) => apiGet<any>(`/admin/users/${id}`),
  createUser: (dto: { role: 'GARAGE_OWNER' | 'ADMIN'; phone?: string; email?: string; fullName?: string; password?: string }) =>
    apiPost<{ user: CustomerProfile; temporaryPassword?: string }>('/admin/users', dto),
  updateUserStatus: (id: string, dto: { status: 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED'; reason?: string }) => apiPatch<CustomerProfile>(`/admin/users/${id}/status`, dto),
  updateUserRole: (id: string, role: string) => apiPatch<CustomerProfile>(`/admin/users/${id}/role`, { role }),
  revokeSessions: (id: string) => apiPost(`/admin/users/${id}/revoke-sessions`),
  requests: (filters?: { status?: string; garageId?: string; customerId?: string; dateFrom?: string; dateTo?: string; staleOnly?: boolean; search?: string; limit?: number; offset?: number }) =>
    apiGet<{ requests: any[]; total: number }>(`/admin/service-requests${qs({ status: filters?.status, garageId: filters?.garageId, customerId: filters?.customerId, dateFrom: filters?.dateFrom, dateTo: filters?.dateTo, staleOnly: filters?.staleOnly, search: filters?.search, limit: filters?.limit, offset: filters?.offset })}`),
  request: (id: string) => apiGet<any>(`/admin/service-requests/${id}`),
  cancelRequest: (id: string, reason: string) => apiPost(`/admin/service-requests/${id}/cancel`, { reason }),
  reassignRequest: (id: string, garageId: string, reason?: string) => apiPost(`/admin/service-requests/${id}/reassign`, { garageId, reason }),
  overrideStatus: (id: string, status: string, reason: string) => apiPost(`/admin/service-requests/${id}/override-status`, { status, reason }),
  updatePayout: (id: string, payoutStatus: string) => apiPatch(`/admin/service-requests/${id}/payout`, { payoutStatus }),
  createCatalog: (dto: { name: string; category?: string; description?: string; iconUrl?: string }) => apiPost<ServiceCatalogItem>('/admin/services-catalog', dto),
  updateCatalog: (id: string, dto: Partial<{ name: string; category: string; description: string; iconUrl: string }>) => apiPatch<ServiceCatalogItem>(`/admin/services-catalog/${id}`, dto),
  deleteCatalog: (id: string) => apiDelete(`/admin/services-catalog/${id}`),
  reviews: (filters?: { garageId?: string; rating?: number; isHidden?: boolean; search?: string; limit?: number; offset?: number }) =>
    apiGet<{ reviews: Review[]; total: number }>(`/admin/reviews${qs({ garageId: filters?.garageId, rating: filters?.rating, isHidden: filters?.isHidden, search: filters?.search, limit: filters?.limit, offset: filters?.offset })}`),
  setReviewVisibility: (id: string, isHidden: boolean) => apiPatch<Review>(`/admin/reviews/${id}/visibility`, { isHidden }),
  deleteReview: (id: string) => apiDelete(`/admin/reviews/${id}`),
  auditLogs: (filters?: { actorId?: string; action?: string; entityType?: string; entityId?: string; dateFrom?: string; dateTo?: string; limit?: number; offset?: number }) =>
    apiGet<AuditLog[]>(`/admin/audit-logs${qs({ actorId: filters?.actorId, action: filters?.action, entityType: filters?.entityType, entityId: filters?.entityId, dateFrom: filters?.dateFrom, dateTo: filters?.dateTo, limit: filters?.limit, offset: filters?.offset })}`),
  settings: () => apiGet<PlatformSettings>('/admin/settings'),
  updateSettings: (dto: Partial<PlatformSettings>) => apiPatch<PlatformSettings>('/admin/settings', dto),
};

export type { GarageSummary };
export const baseUrl = apiBase();
