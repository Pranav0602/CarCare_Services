/**
 * Shared service catalog for the car-care app (mirrors server services_catalog).
 */
export interface ServiceCategory {
  id: string;
  name: string;
  description?: string;
}

export const SERVICE_CATEGORIES: ServiceCategory[] = [
  { id: 'engine', name: 'Engine & Oil', description: 'Oil changes, filters, belts, and more.' },
  { id: 'brakes', name: 'Brake Service', description: 'Pads, discs, calipers and brake fluid.' },
  { id: 'battery', name: 'Battery', description: 'Battery check, test and replacement.' },
  { id: 'tires', name: 'Tires & Wheels', description: 'Rotation, balance, alignment and puncture repair.' },
  { id: 'ac', name: 'AC Service', description: 'AC checkup, regassing and cabin filter.' },
  { id: 'denting', name: 'Denting & Painting', description: 'Scratch and dent removal, repainting.' },
  { id: 'electrical', name: 'Electrical', description: 'Sensors, lights, wiring and alternators.' },
  { id: 'towing', name: 'Towing', description: 'Roadside towing and jump starts.' },
];

export interface ServicePackage {
  id: string;
  name: string;
  description: string;
  durationMins: number;
  icon: string;
}

export const SERVICE_PACKAGES: ServicePackage[] = [
  { id: 'general', name: 'General Service', description: 'Complete checkup of fluids, lights, wipers and undercarriage.', durationMins: 60, icon: 'FlaskOutline' },
  { id: 'oil_change', name: 'Oil & Filter Change', description: 'Drain and replace engine oil and oil filter with fresh oil.', durationMins: 45, icon: 'RefreshOutline' },
  { id: 'brake_check', name: 'Brake Inspection', description: 'Full brake inspection: pads, discs, fluid level and condition.', durationMins: 30, icon: 'BicycleOutline' },
  { id: 'ac_check', name: 'AC Checkup', description: 'Check AC system: compressor, pressure, leak test and cabin filter.', durationMins: 45, icon: 'SnowOutline' },
  { id: 'denting_painting', name: 'Denting & Painting', description: 'Filler, sanding, priming and colour matching for cosmetic repairs.', durationMins: 120, icon: 'BrushOutline' },
];

export interface ServiceStage {
  key: string;
  label: string;
  description: string;
  stageName: 'REQUESTED' | 'QUOTED' | 'CHECKED_IN' | 'IN_PROGRESS' | 'READY' | 'COMPLETED' | 'CANCELLED';
}

export const SERVICE_STAGES: ServiceStage[] = [
  { key: 'REQUESTED', label: 'Requested', description: 'Service request submitted and received by the garage.', stageName: 'REQUESTED' },
  { key: 'QUOTED', label: 'Quote Sent', description: 'Garage sent an itemized quote for customer approval.', stageName: 'QUOTED' },
  { key: 'CHECKED_IN', label: 'Vehicle Checked-in', description: 'Customer approved the quote; the vehicle is being accepted at the garage.', stageName: 'CHECKED_IN' },
  { key: 'IN_PROGRESS', label: 'Diagnostics / Repair in Progress', description: 'Mechanics are diagnosing and working on the vehicle.', stageName: 'IN_PROGRESS' },
  { key: 'READY', label: 'Ready for Pickup', description: 'Repair is complete; vehicle is ready for pickup.', stageName: 'READY' },
  { key: 'COMPLETED', label: 'Completed', description: 'Service is done. You can now leave a review.', stageName: 'COMPLETED' },
];

export const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Requested',
  QUOTED: 'Quote Sent',
  ACCEPTED: 'Vehicle Checked-in',
  IN_PROGRESS: 'In Progress',
  READY: 'Ready for Pickup',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};

export function stageIndex(stageName: string | undefined): number {
  const idx = SERVICE_STAGES.findIndex((s) => s.stageName === stageName);
  return idx === -1 ? 0 : idx;
}
