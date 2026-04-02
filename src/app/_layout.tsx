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
import { verifyAppIntegrity } from '../services/securityService';

// Keep splash screen visible while we initialize the DB
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [integrityError, setIntegrityError] = useState<string | null>(null);
  const router = useRouter();
  const segments = useSegments();
  const bootstrapTenant = useGlobalStore((state) => state.bootstrapTenant);
  const tenantHydrated = useGlobalStore((state) => state.tenantHydrated);
  const currentTenantId = useGlobalStore((state) => state.currentTenantId);

  const bootstrap = useCallback(async () => {
    setReady(false);
    setInitError(null);
    setIntegrityError(null);
    try {
      const integrityStatus = await verifyAppIntegrity();
      if (!integrityStatus.ok) {
        setIntegrityError(
          integrityStatus.reason || 'App integrity verification failed.'
        );
        return;
      }

      initDB();
      await bootstrapTenant();
      console.log('DB initialized');
      setReady(true);
    } catch (e: any) {
      console.error('DB init failed:', e);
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

  if (integrityError) {
    return (
      <View style={styles.loading}>
        <Text style={styles.errorTitle}>App integrity check failed</Text>
        <Text style={styles.errorSub}>{integrityError}</Text>
        <Text style={styles.integrityHint}>
          Install only the official Nexora build from a trusted source.
        </Text>
        <TouchableOpacity style={styles.retryBtn} onPress={bootstrap}>
          <Text style={styles.retryText}>Retry Check</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!ready || !tenantHydrated) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#0f4c81" />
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
    backgroundColor: '#f1f5f9',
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
    backgroundColor: '#0f4c81',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  retryText: {
    color: '#fff',
    fontWeight: '700',
  },
  integrityHint: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 8,
    marginBottom: 16,
    textAlign: 'center',
    paddingHorizontal: 24,
  },
});
