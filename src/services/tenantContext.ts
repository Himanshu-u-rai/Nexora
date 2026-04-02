import { useGlobalStore } from '../store/globalStore';

export function requireTenantId(tenantIdArg?: number): number {
  if (Number.isInteger(tenantIdArg) && (tenantIdArg as number) > 0) {
    return tenantIdArg as number;
  }

  const currentTenantId = useGlobalStore.getState().currentTenantId;
  if (!Number.isInteger(currentTenantId) || (currentTenantId ?? 0) <= 0) {
    throw new Error('Please select a business account first');
  }

  return currentTenantId as number;
}
