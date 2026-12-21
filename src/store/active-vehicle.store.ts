import { create } from 'zustand';

/** Prototype vehicle switcher: id of the vehicle highlighted on Home. */
interface ActiveVehicleState {
  activeVehicleId: string | null;
  setActiveVehicleId: (id: string | null) => void;
}

export const useActiveVehicleStore = create<ActiveVehicleState>()((set) => ({
  activeVehicleId: null,
  setActiveVehicleId: (id) => set({ activeVehicleId: id }),
}));

/** Resolve the active vehicle, falling back to the first saved vehicle. */
export function resolveActiveVehicle<T extends { id: string }>(
  vehicles: T[] | undefined,
  activeVehicleId: string | null,
): T | undefined {
  if (!vehicles?.length) return undefined;
  return vehicles.find((v) => v.id === activeVehicleId) ?? vehicles[0];
}
