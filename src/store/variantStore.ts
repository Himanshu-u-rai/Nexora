import { create } from 'zustand';
import {
  ProductVariant,
  getAllVariants,
  createVariant,
  updateVariant,
  deleteVariant,
} from '../services/variantService';

type VariantState = {
  variants: ProductVariant[];
  loading: boolean;
  fetchVariants: () => Promise<void>;
  addVariant: (data: Omit<ProductVariant, 'id'>) => Promise<number>;
  editVariant: (id: number, data: Omit<ProductVariant, 'id'>) => Promise<void>;
  removeVariant: (id: number) => Promise<void>;
};

export const useVariantStore = create<VariantState>()((set, get) => ({
  variants: [],
  loading: false,

  fetchVariants: async () => {
    set({ loading: true });
    try {
      const variants = await getAllVariants();
      set({ variants });
    } finally {
      set({ loading: false });
    }
  },

  addVariant: async (data) => {
    const id = await createVariant(data);
    await get().fetchVariants();
    return id;
  },

  editVariant: async (id, data) => {
    await updateVariant(id, data);
    await get().fetchVariants();
  },

  removeVariant: async (id) => {
    await deleteVariant(id);
    await get().fetchVariants();
  },
}));
