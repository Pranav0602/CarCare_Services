import { create } from 'zustand';

interface MapStore {
  latitude: number | null;
  longitude: number | null;
  radiusMeters: number;
  category?: string;
  minRating: number | null;
  availableOnly: boolean;
  showUnverified: boolean;

  setLocation: (latitude: number, longitude: number) => void;
  setRadius: (radiusMeters: number) => void;
  setCategory: (category?: string) => void;
  setMinRating: (minRating: number | null) => void;
  setAvailableOnly: (availableOnly: boolean) => void;
}

const DEFAULT_RADIUS = 5000;

export const useMapStore = create<MapStore>()((set) => ({
  latitude: null,
  longitude: null,
  radiusMeters: DEFAULT_RADIUS,
  category: undefined,
  minRating: null,
  availableOnly: true,
  showUnverified: false,

  setLocation: (latitude, longitude) => set({ latitude, longitude }),
  setRadius: (radiusMeters) => set({ radiusMeters }),
  setCategory: (category) => set({ category }),
  setMinRating: (minRating) => set({ minRating }),
  setAvailableOnly: (availableOnly) => set({ availableOnly }),
}));

export const RADIUS_OPTIONS = [2500, 5000, 10000, 25000] as const;
