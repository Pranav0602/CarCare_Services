import { create } from 'zustand';
import type { RecommendedPackage } from '@/constants/prototype';

export type PartsChoice = 'own' | 'garage' | 'none';

export interface CartItem {
  id: string;
  title: string;
  /** Final price incl. parts when garage brings them (INR). */
  price: number;
  requiresParts: boolean;
  partsChoice: PartsChoice;
  partsNote: string;
}

interface CartState {
  items: CartItem[];
  addItem: (item: CartItem) => void;
  removeItem: (id: string) => void;
  toggleItem: (pkg: RecommendedPackage, partsChoice: PartsChoice, partsNote: string) => void;
  clear: () => void;
  has: (id: string) => boolean;
}

/** Price for a package given the buyer's parts choice (prototype logic). */
export function cartPriceFor(pkg: RecommendedPackage, partsChoice: PartsChoice): number {
  if (!pkg.requiresParts) return pkg.price;
  return partsChoice === 'own' ? pkg.price : pkg.price + pkg.partsCost;
}

export const useCartStore = create<CartState>()((set, get) => ({
  items: [],
  addItem: (item) =>
    set((s) => (s.items.some((i) => i.id === item.id) ? s : { items: [...s.items, item] })),
  removeItem: (id) => set((s) => ({ items: s.items.filter((i) => i.id !== id) })),
  toggleItem: (pkg, partsChoice, partsNote) => {
    const { items, removeItem, addItem } = get();
    if (items.some((i) => i.id === pkg.id)) {
      removeItem(pkg.id);
      return;
    }
    const choice: PartsChoice = pkg.requiresParts ? partsChoice : 'none';
    addItem({
      id: pkg.id,
      title: pkg.title,
      price: cartPriceFor(pkg, choice),
      requiresParts: pkg.requiresParts,
      partsChoice: choice,
      partsNote: choice === 'own' ? partsNote : '',
    });
  },
  clear: () => set({ items: [] }),
  has: (id) => get().items.some((i) => i.id === id),
}));
