import { create } from 'zustand';
import type { Garage, ServiceRequest } from '@/types';

interface BookingDraft {
  garage?: Garage;
  vehicleId?: string;
  notes?: string;
  issueImages: string[];
  serviceType: 'PACKAGE' | 'CUSTOM_DIAGNOSTIC';
  servicePackage?: string;
  scheduleDate?: string;
  request?: ServiceRequest;
}

interface BookingStore extends BookingDraft {
  setGarage: (garage?: Garage) => void;
  setVehicleId: (vehicleId?: string) => void;
  setNotes: (notes?: string) => void;
  addIssueImages: (urls: string[]) => void;
  clearIssueImages: () => void;
  setServiceType: (serviceType: 'PACKAGE' | 'CUSTOM_DIAGNOSTIC') => void;
  setServicePackage: (servicePackage?: string) => void;
  setScheduleDate: (scheduleDate?: string) => void;
  setRequest: (request?: ServiceRequest) => void;
  reset: () => void;
}

const initial: BookingDraft = {
  issueImages: [],
  serviceType: 'PACKAGE',
};

export const useBookingStore = create<BookingStore>()((set) => ({
  ...initial,
  setGarage: (garage) => set({ garage }),
  setVehicleId: (vehicleId) => set({ vehicleId }),
  setNotes: (notes) => set({ notes }),
  addIssueImages: (urls) => set((s) => ({ issueImages: [...s.issueImages, ...urls] })),
  clearIssueImages: () => set({ issueImages: [] }),
  setServiceType: (serviceType) => set({ serviceType }),
  setServicePackage: (servicePackage) => set({ servicePackage }),
  setScheduleDate: (scheduleDate) => set({ scheduleDate }),
  setRequest: (request) => set({ request }),
  reset: () => set(initial),
}));
