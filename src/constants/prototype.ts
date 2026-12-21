/**
 * Prototype catalogue ported from autocare_mobile_app_prototype.html
 * (SERVICES, PACKAGES, CAR_BRANDS, BIKE_BRANDS). Display/pricing data for the
 * Home screen; selecting a package feeds the real booking flow (servicePackage
 * is a free-form string in the API payload).
 */
import type { ComponentProps } from 'react';
import type { Ionicons } from '@expo/vector-icons';

export type IoniconName = ComponentProps<typeof Ionicons>['name'];

export interface HomeService {
  id: string;
  title: string;
  icon: IoniconName;
  /** Tailwind-style tint classes from the prototype, as hex pairs. */
  tintBg: string;
  tintFg: string;
  badge?: string;
  /** Existing SERVICE_CATEGORIES id this maps to, when one exists. */
  categoryId?: string;
}

export const HOME_SERVICES: HomeService[] = [
  { id: 'periodic', title: 'Periodic Service', icon: 'construct-outline', tintBg: '#FFF7ED', tintFg: '#EA580C', badge: 'Popular' },
  { id: 'ac', title: 'AC Service & Repair', icon: 'snow-outline', tintBg: '#F0F9FF', tintFg: '#0284C7', categoryId: 'ac' },
  { id: 'batteries', title: 'Batteries', icon: 'flash-outline', tintBg: '#ECFDF5', tintFg: '#059669', categoryId: 'battery' },
  { id: 'tyres', title: 'Tyres & Wheel Care', icon: 'disc-outline', tintBg: '#F1F5F9', tintFg: '#334155', categoryId: 'tires' },
  { id: 'denting', title: 'Denting & Painting', icon: 'color-palette-outline', tintBg: '#FAF5FF', tintFg: '#9333EA', categoryId: 'denting' },
  { id: 'wash', title: 'Car Wash & Detailing', icon: 'sparkles-outline', tintBg: '#EFF6FF', tintFg: '#2563EB' },
  { id: 'windshield', title: 'Windshield & Glass', icon: 'shield-outline', tintBg: '#F0FDFA', tintFg: '#0D9488' },
  { id: 'rsa', title: 'Emergency RSA', icon: 'call-outline', tintBg: '#FFF1F2', tintFg: '#E11D48', badge: '24x7', categoryId: 'towing' },
];

export interface RecommendedPackage {
  id: string;
  title: string;
  subtitle: string;
  /** Labour price (INR). */
  price: number;
  originalPrice: number;
  requiresParts: boolean;
  partsCost: number;
  partsLabel: string;
  duration: string;
  warranty: string;
  rating: string;
  reviews: string;
  points: string[];
  tag: string;
}

export const RECOMMENDED_PACKAGES: RecommendedPackage[] = [
  {
    id: 'pkg-standard',
    title: 'Standard Service',
    subtitle: 'Every 10,000 Kms or 6 Months',
    price: 1549,
    originalPrice: 4499,
    requiresParts: true,
    partsCost: 1450,
    partsLabel: 'OEM Engine Oil, Oil & Air Filters (6-mo warranty)',
    duration: '4 Hrs Taken',
    warranty: '1000 Kms / 1 Month Warranty',
    rating: '4.8',
    reviews: '12.4k',
    points: ['Engine Oil Replacement', 'Oil & Air Filter Cleaning', 'Coolant Top Up', 'Interior Vacuuming', 'Car Wash & Tyre Polish'],
    tag: 'Best Seller',
  },
  {
    id: 'pkg-comprehensive',
    title: 'Comprehensive Service',
    subtitle: 'Every 20,000 Kms or 12 Months',
    price: 2499,
    originalPrice: 6999,
    requiresParts: true,
    partsCost: 2300,
    partsLabel: 'OEM Filters, Coolant, Brake Fluid & Spark Plugs',
    duration: '6 Hrs Taken',
    warranty: '1000 Kms / 1 Month Warranty',
    rating: '4.9',
    reviews: '8.1k',
    points: ['Everything in Standard Service', 'AC Filter & Fuel Filter', 'Brake Pads Inspection', 'Wheel Alignment & Balancing', 'Full Body Wax Polish'],
    tag: 'Recommended',
  },
  {
    id: 'pkg-wash',
    title: 'Express Doorstep Wash',
    subtitle: 'Foam wash at your location',
    price: 599,
    originalPrice: 899,
    requiresParts: false,
    partsCost: 0,
    partsLabel: '',
    duration: '45 Mins',
    warranty: 'Spotless Guarantee',
    rating: '4.7',
    reviews: '19.2k',
    points: ['High-Pressure Foam Wash', 'Dashboard & Console Polish', 'Interior Deep Vacuuming', 'Tyre Dressing & Glass Clean'],
    tag: 'Doorstep',
  },
  {
    id: 'pkg-ac',
    title: 'High Performance AC',
    subtitle: 'Complete cooling restoration',
    price: 999,
    originalPrice: 2800,
    requiresParts: true,
    partsCost: 900,
    partsLabel: 'AC Gas Refill (600g) & Cabin Air Filter',
    duration: '3 Hrs Taken',
    warranty: '6 Months Warranty',
    rating: '4.8',
    reviews: '5.3k',
    points: ['AC Gas Refill (Up to 600g)', 'Condenser Cleaning', 'AC Filter Replacement', 'Cooling Coil Inspection'],
    tag: 'Summer Pick',
  },
];

export interface VehicleBrand {
  name: string;
  short: string;
  color: string;
}

export const CAR_BRANDS: VehicleBrand[] = [
  { name: 'Tata', short: 'T', color: '#2563EB' },
  { name: 'Maruti Suzuki', short: 'MS', color: '#4F46E5' },
  { name: 'Hyundai', short: 'H', color: '#0284C7' },
  { name: 'Honda', short: 'HO', color: '#DC2626' },
  { name: 'Mahindra', short: 'M', color: '#1E293B' },
  { name: 'Toyota', short: 'TY', color: '#E11D48' },
];

export const BIKE_BRANDS: VehicleBrand[] = [
  { name: 'Hero', short: 'HR', color: '#DC2626' },
  { name: 'Honda', short: 'HD', color: '#E11D48' },
  { name: 'Royal Enfield', short: 'RE', color: '#0F172A' },
  { name: 'Bajaj', short: 'BJ', color: '#1D4ED8' },
  { name: 'TVS', short: 'TV', color: '#4F46E5' },
  { name: 'Yamaha', short: 'YM', color: '#0369A1' },
];
