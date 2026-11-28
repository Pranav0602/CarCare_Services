// Shared client types for the car-care mobile app.

export interface Vehicle {
  id: string;
  userId?: string;
  make?: string | null;
  model?: string | null;
  year?: number | null;
  licensePlate?: string | null;
  fuelType?: string | null;
  vin?: string | null;
  mileage?: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface GarageService {
  id: string;
  garageId?: string;
  serviceId?: string;
  name?: string;
  category?: string | null;
  iconUrl?: string | null;
  basePrice?: string | null;
  estimatedDurationMins?: number | null;
  isAvailable: boolean;
  createdAt?: string;
}

export interface Garage {
  id: string;
  ownerId?: string | null;
  name: string;
  description?: string | null;
  address?: string | null;
  phone?: string | null;
  ratingAvg?: string | null;
  totalReviews?: number;
  isVerified: boolean;
  latitude?: number | null;
  longitude?: number | null;
  distanceMeters?: number;
  services?: GarageService[];
  openingHours?: string[][] | null;
  rating?: number;
}

export interface ServiceRequest {
  id: string;
  customerId?: string;
  garageId?: string;
  vehicleId?: string;
  status: 'PENDING' | 'QUOTED' | 'ACCEPTED' | 'IN_PROGRESS' | 'READY' | 'COMPLETED' | 'CANCELLED';
  serviceType?: 'PACKAGE' | 'CUSTOM_DIAGNOSTIC';
  servicePackage?: string | null;
  notes?: string | null;
  issueImages?: string[] | null;
  scheduleDate?: string | null;
  totalAmount?: string | null;
  createdAt?: string;
  updatedAt?: string;
  garageName?: string;
  quote?: Quote | null;
  messages?: ServiceMessage[];
}

export interface QuoteItem {
  description: string;
  qty: number;
  unit_price: number;
}

export interface Quote {
  id: string;
  serviceRequestId?: string;
  garageId?: string;
  items: QuoteItem[];
  tax?: string | null;
  total?: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt?: string;
  updatedAt?: string;
}

export interface TrackingLog {
  id: string;
  stageName: string;
  remarks?: string | null;
  mediaUrls?: string[] | null;
  createdAt?: string;
}

export interface Review {
  id: string;
  serviceRequestId?: string;
  garageId?: string;
  customerId?: string;
  rating: number;
  comment?: string | null;
  createdAt?: string;
}

export interface ServiceMessage {
  id: string;
  serviceRequestId?: string;
  senderId?: string;
  senderRole: 'CUSTOMER' | 'GARAGE_OWNER' | 'ADMIN';
  content: string;
  mediaUrls?: string[] | null;
  isRead: boolean;
  createdAt?: string;
}

export type ServiceStageName = 'REQUESTED' | 'QUOTED' | 'CHECKED_IN' | 'IN_PROGRESS' | 'READY' | 'COMPLETED' | 'CANCELLED';

export interface ServiceStage {
  key: string;
  label: string;
  description?: string;
}

export interface ApiError extends Error {
  statusCode: number;
  error?: string;
  path?: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  userId: string;
  role: string;
  fullName?: string;
}

export type UserRole = 'CUSTOMER' | 'GARAGE_OWNER' | 'ADMIN';

export type ServiceRequestWithGarage = ServiceRequest & { garageName?: string };

export type QuoteNegotiateItem = { description: string; qty?: number; unitPrice?: number };
