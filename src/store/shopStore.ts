import { create } from 'zustand';
import {
  Shop,
  getAllShops,
  createShop,
  updateShop,
  deleteShop,
} from '../services/shopService';

type ShopState = {
  shops: Shop[];
  loading: boolean;
  fetchShops: () => Promise<void>;
  addShop: (data: Omit<Shop, 'id'>) => Promise<number>;
  editShop: (id: number, data: Omit<Shop, 'id'>) => Promise<void>;
  removeShop: (id: number) => Promise<void>;
};

export const useShopStore = create<ShopState>()((set, get) => ({
  shops: [],
  loading: false,

  fetchShops: async () => {
    set({ loading: true });
    try {
      const shops = await getAllShops();
      set({ shops });
    } finally {
      set({ loading: false });
    }
  },

  addShop: async (data) => {
    const id = await createShop(data);
    await get().fetchShops();
    return id;
  },

  editShop: async (id, data) => {
    await updateShop(id, data);
    await get().fetchShops();
  },

  removeShop: async (id) => {
    await deleteShop(id);
    await get().fetchShops();
  },
}));
