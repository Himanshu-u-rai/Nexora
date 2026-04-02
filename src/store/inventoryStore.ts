import { create } from 'zustand';
import {
  InventoryItem,
  getAllInventory,
  getLowStockItems,
} from '../services/inventoryService';

type InventoryState = {
  inventory: InventoryItem[];
  lowStockItems: InventoryItem[];
  loading: boolean;
  fetchInventory: () => Promise<void>;
  fetchLowStock: () => Promise<void>;
};

export const useInventoryStore = create<InventoryState>()((set) => ({
  inventory: [],
  lowStockItems: [],
  loading: false,

  fetchInventory: async () => {
    set({ loading: true });
    try {
      const inventory = await getAllInventory();
      set({ inventory });
    } finally {
      set({ loading: false });
    }
  },

  fetchLowStock: async () => {
    const lowStockItems = await getLowStockItems();
    set({ lowStockItems });
  },
}));
