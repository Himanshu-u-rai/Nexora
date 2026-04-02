import { Redirect } from 'expo-router';
import { useGlobalStore } from '../store/globalStore';

export default function Index() {
  const currentTenantId = useGlobalStore((state) => state.currentTenantId);
  const tenantHydrated = useGlobalStore((state) => state.tenantHydrated);

  if (!tenantHydrated) {
    return null;
  }

  return <Redirect href={currentTenantId ? '/(tabs)/dashboard' : '/tenant'} />;
}
