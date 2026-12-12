import { create } from 'zustand';
import type { Garage, ServiceRequest } from '@/types';
import type { BookingServiceType, FulfillmentType } from '@/utils/booking';

export interface PendingPhoto {
  uri: string;
  type?: string;
  name?: string;
}

export interface BookingDraft {
  garage?: Garage;
  vehicleId?: string;
  notes?: string;
  /** Final uploaded photo URLs. */
  issueImages: string[];
  /** Locally-picked photos not yet uploaded (retained across navigation/errors). */
  pendingPhotos: PendingPhoto[];
  serviceType: BookingServiceType;
  servicePackage?: string;
  /** Custom diagnostic issue description. */
  issueDescription?: string;
  /** ISO 8601 UTC timestamp. */
  scheduleDate?: string;
  /** Saved address for MOBILE_SERVICE fulfillment. */
  addressId?: string;
  fulfillmentType?: FulfillmentType;
  request?: ServiceRequest;
}

interface BookingStore extends BookingDraft {
  setGarage: (garage?: Garage) => void;
  setVehicleId: (vehicleId?: string) => void;
  setNotes: (notes?: string) => void;
  setIssueDescription: (issueDescription?: string) => void;
  addIssueImages: (urls: string[]) => void;
  clearIssueImages: () => void;
  setPendingPhotos: (photos: PendingPhoto[]) => void;
  addPendingPhotos: (photos: PendingPhoto[]) => void;
  clearPendingPhotos: () => void;
  setServiceType: (serviceType: BookingServiceType) => void;
  setServicePackage: (servicePackage?: string) => void;
  setScheduleDate: (scheduleDate?: string) => void;
  setAddressId: (addressId?: string) => void;
  setFulfillmentType: (fulfillmentType?: FulfillmentType) => void;
  setRequest: (request?: ServiceRequest) => void;
  /** Snapshot current draft (for restoring after add-and-return). */
  snapshot: () => BookingDraft;
  reset: () => void;
}

const initial: BookingDraft = {
  issueImages: [],
  pendingPhotos: [],
  serviceType: 'PACKAGE',
};

export const useBookingStore = create<BookingStore>()((set, get) => ({
  ...initial,
  setGarage: (garage) => set({ garage }),
  setVehicleId: (vehicleId) => set({ vehicleId }),
  setNotes: (notes) => set({ notes }),
  setIssueDescription: (issueDescription) => set({ issueDescription }),
  addIssueImages: (urls) => set((s) => ({ issueImages: [...s.issueImages, ...urls] })),
  clearIssueImages: () => set({ issueImages: [] }),
  setPendingPhotos: (pendingPhotos) => set({ pendingPhotos }),
  addPendingPhotos: (photos) => set((s) => ({ pendingPhotos: [...s.pendingPhotos, ...photos] })),
  clearPendingPhotos: () => set({ pendingPhotos: [] }),
  setServiceType: (serviceType) => set({ serviceType }),
  setServicePackage: (servicePackage) => set({ servicePackage }),
  setScheduleDate: (scheduleDate) => set({ scheduleDate }),
  setAddressId: (addressId) => set({ addressId }),
  setFulfillmentType: (fulfillmentType) => set({ fulfillmentType }),
  setRequest: (request) => set({ request }),
  snapshot: () => {
    const s = get();
    return {
      garage: s.garage,
      vehicleId: s.vehicleId,
      notes: s.notes,
      issueImages: s.issueImages,
      pendingPhotos: s.pendingPhotos,
      serviceType: s.serviceType,
      servicePackage: s.servicePackage,
      issueDescription: s.issueDescription,
      scheduleDate: s.scheduleDate,
      addressId: s.addressId,
      fulfillmentType: s.fulfillmentType,
    };
  },
  reset: () => set(initial),
}));
