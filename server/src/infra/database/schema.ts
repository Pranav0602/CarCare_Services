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
} from 'drizzle-orm/pg-core';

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

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  phone: varchar('phone', { length: 20 }).unique(),
  email: varchar('email', { length: 255 }),
  fullName: varchar('full_name', { length: 255 }).notNull().default(''),
  avatarUrl: text('avatar_url'),
  role: varchar('role', { length: 20 }).notNull().default('CUSTOMER'),
  passwordHash: text('password_hash'),
  isVerified: boolean('is_verified').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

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
  ownerId: uuid('owner_id').notNull().references(() => users.id, { onDelete: 'set null' }),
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
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const serviceTrackingLogs = pgTable('service_tracking_logs', {
  id: uuid('id').primaryKey().defaultRandom(),
  serviceRequestId: uuid('service_request_id').notNull().references(() => serviceRequests.id, { onDelete: 'cascade' }),
  stageName: varchar('stage_name', { length: 100 }).notNull(),
  remarks: text('remarks'),
  mediaUrls: text('media_urls').array(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const reviews = pgTable('reviews', {
  id: uuid('id').primaryKey().defaultRandom(),
  serviceRequestId: uuid('service_request_id').notNull().references(() => serviceRequests.id, { onDelete: 'cascade' }),
  garageId: uuid('garage_id').notNull().references(() => garages.id, { onDelete: 'cascade' }),
  customerId: uuid('customer_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  rating: integer('rating').notNull(),
  comment: text('comment'),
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
