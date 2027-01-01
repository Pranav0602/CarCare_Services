import {
  boolean,
  decimal,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
  customType,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

/**
 * PostGIS geography column. The DDL migration (db/migrations/001_init.sql) defines it as
 * `GEOGRAPHY(POINT, 4326) GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography) STORED`.
 * Drizzle does not natively support PostGIS typmods, so we model it as text; all spatial
 * operations go through raw SQL (garages.service.ts / db/migrations/001_init.sql).
 */
export const geographyPoint = customType<{ data: string }>({
  dataType: () => 'GEOGRAPHY(POINT,4326)',
  toDriver: (value: unknown) => value as string,
  fromDriver: (value: unknown) => value as string,
});

export const serviceStatusEnum = pgEnum(
  'service_status',
  ['PENDING', 'QUOTED', 'ACCEPTED', 'IN_PROGRESS', 'READY', 'COMPLETED', 'CANCELLED'],
);
export const serviceTypeEnum = pgEnum('service_type', ['PACKAGE', 'CUSTOM_DIAGNOSTIC']);
export const quoteStatusEnum = pgEnum('quote_status', ['PENDING', 'APPROVED', 'REJECTED']);

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    phone: varchar('phone', { length: 20 }).unique(),
    email: varchar('email', { length: 255 }),
    fullName: varchar('full_name', { length: 255 }).notNull().default(''),
    avatarUrl: text('avatar_url'),
    role: varchar('role', { length: 20 }).notNull().default('CUSTOMER'),
    passwordHash: text('password_hash'),
    isVerified: boolean('is_verified').notNull().default(false),
    accountStatus: varchar('account_status', { length: 20 }).notNull().default('ACTIVE'),
    suspensionReason: text('suspension_reason'),
    suspendedAt: timestamp('suspended_at', { withTimezone: true }),
    // FK to users(id) is declared in migration 003 (self-reference; kept as plain uuid here to avoid circular inference).
    suspendedBy: uuid('suspended_by'),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    mustChangePassword: boolean('must_change_password').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('users_email_lower_unique').on(sql`lower(${t.email})`).where(sql`${t.email} IS NOT NULL`)],
);

export const vehicles = pgTable('vehicles', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  make: varchar('make', { length: 100 }),
  model: varchar('model', { length: 100 }),
  year: integer('year'),
  licensePlate: varchar('license_plate', { length: 20 }),
  fuelType: varchar('fuel_type', { length: 20 }),
  vin: varchar('vin', { length: 17 }),
  mileage: integer('mileage').default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const garages = pgTable('garages', {
  id: uuid('id').primaryKey().defaultRandom(),
  ownerId: uuid('owner_id').references(() => users.id, { onDelete: 'set null' }),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  phone: varchar('phone', { length: 20 }),
  address: text('address'),
  ratingAvg: decimal('rating_avg', { precision: 3, scale: 2 }),
  totalReviews: integer('total_reviews').notNull().default(0),
  isVerified: boolean('is_verified').notNull().default(false),
  operatingHours: jsonb('operating_hours'),
  latitude: doublePrecision('latitude'),
  longitude: doublePrecision('longitude'),
  location: geographyPoint('location'),
  /** GARAGE_DROPOFF (default) | MOBILE_SERVICE. Controls whether a customer service address is required. */
  fulfillmentType: varchar('fulfillment_type', { length: 20 }).notNull().default('GARAGE_DROPOFF'),
  verificationStatus: varchar('verification_status', { length: 20 }).notNull().default('PENDING'),
  rejectionReason: text('rejection_reason'),
  verifiedBy: uuid('verified_by').references(() => users.id, { onDelete: 'set null' }),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  isAcceptingOrders: boolean('is_accepting_orders').notNull().default(true),
  serviceRadiusKm: integer('service_radius_km').default(10),
  commissionRate: decimal('commission_rate', { precision: 5, scale: 2 }).notNull().default('10.00'),
  businessLicenseUrl: text('business_license_url'),
  verificationDocs: text('verification_docs').array(),
  coverImageUrl: text('cover_image_url'),
  galleryUrls: text('gallery_urls').array(),
  city: varchar('city', { length: 100 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const servicesCatalog = pgTable('services_catalog', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 100 }).notNull(),
  category: varchar('category', { length: 50 }),
  description: text('description'),
  iconUrl: text('icon_url'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const garageServices = pgTable(
  'garage_services',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    garageId: uuid('garage_id').notNull().references(() => garages.id, { onDelete: 'cascade' }),
    serviceId: uuid('service_id').notNull().references(() => servicesCatalog.id, { onDelete: 'cascade' }),
    basePrice: decimal('base_price', { precision: 10, scale: 2 }),
    estimatedDurationMins: integer('estimated_duration_mins'),
    isAvailable: boolean('is_available').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_garage_services_garage').on(t.garageId)],
);

export const serviceRequests = pgTable('service_requests', {
  id: uuid('id').primaryKey().defaultRandom(),
  customerId: uuid('customer_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  garageId: uuid('garage_id').notNull().references(() => garages.id, { onDelete: 'cascade' }),
  vehicleId: uuid('vehicle_id').notNull().references(() => vehicles.id, { onDelete: 'cascade' }),
  status: serviceStatusEnum('status').notNull().default('PENDING'),
  serviceType: serviceTypeEnum('service_type').notNull().default('PACKAGE'),
  servicePackage: varchar('service_package', { length: 100 }),
  notes: text('notes'),
  issueImages: text('issue_images').array(),
  scheduleDate: timestamp('schedule_date', { withTimezone: true }),
  /** Customer service address for MOBILE_SERVICE fulfillment; null for garage drop-off. */
  addressId: uuid('address_id').references(() => customerAddresses.id, { onDelete: 'set null' }),
  totalAmount: decimal('total_amount', { precision: 10, scale: 2 }),
  cancelledByRole: varchar('cancelled_by_role', { length: 20 }),
  cancellationReason: text('cancellation_reason'),
  acceptedAt: timestamp('accepted_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  assignedGarageNotes: text('assigned_garage_notes'),
  commissionAmount: decimal('commission_amount', { precision: 10, scale: 2 }),
  payoutStatus: varchar('payout_status', { length: 20 }).notNull().default('UNSETTLED'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const customerAddresses = pgTable(
  'customer_addresses',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    customerId: uuid('customer_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    label: varchar('label', { length: 100 }).notNull().default('Home'),
    recipientName: varchar('recipient_name', { length: 255 }),
    phone: varchar('phone', { length: 20 }),
    addressLine1: varchar('address_line1', { length: 255 }).notNull(),
    addressLine2: varchar('address_line2', { length: 255 }),
    city: varchar('city', { length: 100 }).notNull(),
    region: varchar('region', { length: 100 }),
    postalCode: varchar('postal_code', { length: 20 }),
    country: varchar('country', { length: 100 }).notNull().default('US'),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    deliveryInstructions: text('delivery_instructions'),
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_customer_addresses_customer').on(t.customerId)],
);

export const quotes = pgTable('quotes', {
  id: uuid('id').primaryKey().defaultRandom(),
  serviceRequestId: uuid('service_request_id').notNull().references(() => serviceRequests.id, { onDelete: 'cascade' }),
  garageId: uuid('garage_id').notNull().references(() => garages.id, { onDelete: 'cascade' }),
  items: jsonb('items').notNull().default({}).$type<Array<{ description: string; qty: number; unit_price: number }>>(),
  tax: decimal('tax', { precision: 10, scale: 2 }).default('0'),
  total: decimal('total', { precision: 10, scale: 2 }),
  status: quoteStatusEnum('status').notNull().default('PENDING'),
  notes: text('notes'),
  validUntil: timestamp('valid_until', { withTimezone: true }),
  revisionCount: integer('revision_count').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const serviceTrackingLogs = pgTable('service_tracking_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  serviceRequestId: uuid('service_request_id').notNull().references(() => serviceRequests.id, { onDelete: 'cascade' }),
  stageName: varchar('stage_name', { length: 100 }).notNull(),
  remarks: text('remarks'),
  mediaUrls: text('media_urls').array(),
  actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
  actorRole: varchar('actor_role', { length: 20 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const reviews = pgTable('reviews', {
  id: uuid('id').primaryKey().defaultRandom(),
  serviceRequestId: uuid('service_request_id').notNull().references(() => serviceRequests.id, { onDelete: 'cascade' }),
  garageId: uuid('garage_id').notNull().references(() => garages.id, { onDelete: 'cascade' }),
  customerId: uuid('customer_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  rating: integer('rating').notNull(),
  comment: text('comment'),
  garageReply: text('garage_reply'),
  garageRepliedAt: timestamp('garage_replied_at', { withTimezone: true }),
  isHidden: boolean('is_hidden').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const serviceMessages = pgTable('service_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  serviceRequestId: uuid('service_request_id').notNull().references(() => serviceRequests.id, { onDelete: 'cascade' }),
  senderId: uuid('sender_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  senderRole: varchar('sender_role', { length: 20 }).notNull(),
  content: text('content').notNull(),
  mediaUrls: text('media_urls').array(),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    actorRole: varchar('actor_role', { length: 20 }),
    action: varchar('action', { length: 100 }).notNull(),
    entityType: varchar('entity_type', { length: 50 }).notNull(),
    entityId: uuid('entity_id'),
    metadata: jsonb('metadata'),
    ipAddress: varchar('ip_address', { length: 64 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_audit_logs_entity').on(t.entityType, t.entityId),
    index('idx_audit_logs_actor').on(t.actorId),
    index('idx_audit_logs_created').on(t.createdAt),
  ],
);

export const platformSettings = pgTable('platform_settings', {
  id: uuid('id').primaryKey().defaultRandom(),
  key: varchar('key', { length: 100 }).notNull().unique(),
  value: text('value'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type AuditLog = typeof auditLogs.$inferSelect;
export type PlatformSetting = typeof platformSettings.$inferSelect;

export type User = typeof users.$inferSelect;
export type Vehicle = typeof vehicles.$inferSelect;
export type Garage = typeof garages.$inferSelect;
export type ServiceCatalog = typeof servicesCatalog.$inferSelect;
export type GarageService = typeof garageServices.$inferSelect;
export type ServiceRequest = typeof serviceRequests.$inferSelect;
export type Quote = typeof quotes.$inferSelect;
export type TrackingLog = typeof serviceTrackingLogs.$inferSelect;
export type Review = typeof reviews.$inferSelect;
export type ServiceMessage = typeof serviceMessages.$inferSelect;
export type CustomerAddress = typeof customerAddresses.$inferSelect;

export type ServiceStatus = 'PENDING' | 'QUOTED' | 'ACCEPTED' | 'IN_PROGRESS' | 'READY' | 'COMPLETED' | 'CANCELLED';
export type ServiceType = 'PACKAGE' | 'CUSTOM_DIAGNOSTIC';
export type QuoteStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type UserRole = 'CUSTOMER' | 'GARAGE_OWNER' | 'ADMIN';
export type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED';
export type GarageVerificationStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
export type PayoutStatus = 'UNSETTLED' | 'PENDING' | 'PAID' | 'HELD';
