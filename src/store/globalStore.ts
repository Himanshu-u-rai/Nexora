import { create } from 'zustand';
import {
  Tenant,
  bootstrapTenantSelection,
  createTenant,
  deleteTenantById,
  getAllTenants,
  setPersistedTenantId,
} from '../services/tenantService';

type GlobalState = {
  user: string | null;
  tenants: Tenant[];
  currentTenantId: number | null;
  tenantHydrated: boolean;
  setUser: (user: string | null) => void;
  refreshTenants: () => Promise<void>;
  bootstrapTenant: () => Promise<void>;
  setTenant: (tenantId: number) => Promise<void>;
  createTenantAndSelect: (name: string) => Promise<number>;
  deleteTenant: (tenantId: number) => Promise<void>;
};

export const useGlobalStore = create<GlobalState>((set, get) => ({
  user: null,
  tenants: [],
  currentTenantId: null,
  tenantHydrated: false,

  setUser: (user) => set({ user }),

  refreshTenants: async () => {
    const tenants = await getAllTenants();
    set({ tenants });
  },

  bootstrapTenant: async () => {
    const { tenants, currentTenantId } = await bootstrapTenantSelection();
    set({ tenants, currentTenantId, tenantHydrated: true });
  },

  setTenant: async (tenantId) => {
    const tenants = await getAllTenants();
    const exists = tenants.some((tenant) => tenant.id === tenantId);
    if (!exists) {
      throw new Error('Selected business account no longer exists');
    }

    await setPersistedTenantId(tenantId);
    set({ tenants, currentTenantId: tenantId });
  },

  createTenantAndSelect: async (name) => {
    const tenantId = await createTenant(name);
    const tenants = await getAllTenants();
    await setPersistedTenantId(tenantId);
    set({ tenants, currentTenantId: tenantId });
    return tenantId;
  },

  deleteTenant: async (tenantId) => {
    const currentTenantId = get().currentTenantId;
    await deleteTenantById(tenantId);

    const tenants = await getAllTenants();
    const hasCurrent =
      currentTenantId != null && tenants.some((tenant) => tenant.id === currentTenantId);

    const nextTenantId = hasCurrent
      ? currentTenantId
      : tenants.length
      ? tenants[0].id
      : null;

    if (nextTenantId) {
      await setPersistedTenantId(nextTenantId);
    }

    set({ tenants, currentTenantId: nextTenantId });
  },
}));
