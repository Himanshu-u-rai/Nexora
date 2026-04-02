import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
} from 'react-native';
import { Slot, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { initDB } from '../db/db';
import { useGlobalStore } from '../store/globalStore';

// Keep splash screen visible while we initialize the DB
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const router = useRouter();
  const segments = useSegments();
  const bootstrapTenant = useGlobalStore((state) => state.bootstrapTenant);
  const tenantHydrated = useGlobalStore((state) => state.tenantHydrated);
  const currentTenantId = useGlobalStore((state) => state.currentTenantId);

  const bootstrap = useCallback(async () => {
    setReady(false);
    setInitError(null);
    try {
      initDB();
      await bootstrapTenant();
      console.log('✅ DB initialized');
      setReady(true);
    } catch (e: any) {
      console.error('❌ DB init failed:', e);
      setInitError(e?.message || 'Database initialization failed');
    } finally {
      await SplashScreen.hideAsync().catch(() => {});
    }
  }, [bootstrapTenant]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (!ready || !tenantHydrated) {
      return;
    }

    const inTenantFlow = segments[0] === 'tenant';
    if (!currentTenantId && !inTenantFlow) {
      router.replace('/tenant');
    }
  }, [ready, tenantHydrated, currentTenantId, segments, router]);

  if (initError) {
    return (
      <View style={styles.loading}>
        <Text style={styles.errorTitle}>Database failed to initialize</Text>
        <Text style={styles.errorSub}>{initError}</Text>
        <TouchableOpacity style={styles.retryBtn} onPress={bootstrap}>
          <Text style={styles.retryText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!ready || !tenantHydrated) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#1a56db" />
      </View>
    );
  }

  return <Slot />;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f3f4f6',
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 6,
  },
  errorSub: {
    fontSize: 13,
    color: '#6b7280',
    marginBottom: 14,
    textAlign: 'center',
    paddingHorizontal: 24,
  },
  retryBtn: {
    backgroundColor: '#1a56db',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  retryText: {
    color: '#fff',
    fontWeight: '700',
  },
});
