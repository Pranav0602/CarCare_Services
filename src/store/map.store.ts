import { create } from 'zustand';

export type LocationSource = 'gps' | 'manual' | 'search' | 'saved';

interface MapStore {
  latitude: number | null;
  longitude: number | null;
  /** Where the current search center came from (drives header label + recenter). */
  locationSource: LocationSource | null;
  /** Human-readable label for the current center (saved address name, "Current location", …). */
  addressLabel: string | null;
  radiusMeters: number;
  category?: string;
  minRating: number | null;
  availableOnly: boolean;
  showUnverified: boolean;

  setLocation: (latitude: number, longitude: number, opts?: { source?: LocationSource; label?: string | null }) => void;
  setRadius: (radiusMeters: number) => void;
  setCategory: (category?: string) => void;
  setMinRating: (minRating: number | null) => void;
  setAvailableOnly: (availableOnly: boolean) => void;
  setShowUnverified: (showUnverified: boolean) => void;
}

const DEFAULT_RADIUS = 5000;

export const useMapStore = create<MapStore>()((set) => ({
  latitude: null,
  longitude: null,
  locationSource: null,
  addressLabel: null,
  radiusMeters: DEFAULT_RADIUS,
  category: undefined,
  minRating: null,
  availableOnly: true,
  showUnverified: false,

  setLocation: (latitude, longitude, opts) =>
    set({
      latitude,
      longitude,
      locationSource: opts?.source ?? 'gps',
      addressLabel: opts?.label ?? null,
    }),
  setRadius: (radiusMeters) => set({ radiusMeters }),
  setCategory: (category) => set({ category }),
  setMinRating: (minRating) => set({ minRating }),
  setAvailableOnly: (availableOnly) => set({ availableOnly }),
  setShowUnverified: (showUnverified) => set({ showUnverified }),
}));

export const RADIUS_OPTIONS = [2500, 5000, 10000, 25000] as const;
