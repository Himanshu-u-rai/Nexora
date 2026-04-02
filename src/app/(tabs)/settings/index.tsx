import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Alert,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { getProfile, updateProfile, UserProfile } from '../../../services/settingsService';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import BrandLogo from '../../../components/BrandLogo';
import { useGlobalStore } from '../../../store/globalStore';

export default function SettingsScreen() {
  const router = useRouter();
  const tenants = useGlobalStore((state) => state.tenants);
  const currentTenantId = useGlobalStore((state) => state.currentTenantId);
  const currentTenantName =
    tenants.find((tenant) => tenant.id === currentTenantId)?.name ??
    'No Business Selected';

  const [profile, setProfile] = useState<UserProfile>({
    businessName: '',
    ownerName: '',
    phone: '',
    address: '',
    gstNumber: '',
  });
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        try {
          const p = await getProfile();
          setProfile(p);
        } catch (e: any) {
          Alert.alert('Error', e?.message || 'Could not load profile');
        } finally {
          setLoaded(true);
        }
      })();
    }, [])
  );

  const handleSave = async () => {
    if (!profile.businessName.trim()) {
      Alert.alert('Validation', 'Business name is required');
      return;
    }
    setSaving(true);
    try {
      await updateProfile(profile);
      Alert.alert('Saved', 'Your profile has been updated');
    } catch (e) {
      Alert.alert('Error', 'Could not save profile');
    } finally {
      setSaving(false);
    }
  };

  const update = (key: keyof UserProfile, value: string) => {
    setProfile((prev) => ({ ...prev, [key]: value }));
  };

  if (!loaded) {
    return (
      <View style={styles.loading}>
        <Text>Loading...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {/* Avatar / Header */}
      <View style={styles.header}>
        <View style={styles.avatarCircle}>
          <Text style={styles.avatarText}>
            {profile.ownerName
              ? profile.ownerName.charAt(0).toUpperCase()
              : profile.businessName.charAt(0).toUpperCase()}
          </Text>
        </View>
        <Text style={styles.headerName}>
          {profile.ownerName || 'Your Name'}
        </Text>
        <Text style={styles.headerBiz}>
          {profile.businessName || 'Business Name'}
        </Text>
      </View>

      {/* Business Info */}
      <Text style={styles.sectionTitle}>Business Details</Text>
      <Card>
        <Input
          label="Business Name *"
          value={profile.businessName}
          onChangeText={(v) => update('businessName', v)}
          placeholder="e.g. Horizon Trading Co."
        />
        <Input
          label="Owner / Your Name"
          value={profile.ownerName}
          onChangeText={(v) => update('ownerName', v)}
          placeholder="e.g. Rajesh Sharma"
        />
        <Input
          label="Phone Number"
          value={profile.phone}
          onChangeText={(v) => update('phone', v)}
          keyboardType="phone-pad"
          placeholder="e.g. 9876543210"
        />
        <Input
          label="Address"
          value={profile.address}
          onChangeText={(v) => update('address', v)}
          placeholder="e.g. Main Market, Sector 12, Delhi"
          multiline
        />
        <Input
          label="GST Number (optional)"
          value={profile.gstNumber}
          onChangeText={(v) => update('gstNumber', v)}
          placeholder="e.g. 07AAACR5055K1Z5"
        />
      </Card>

      <Button
        label="Save Profile"
        onPress={handleSave}
        loading={saving}
        fullWidth
        style={{ marginTop: 4 }}
      />

      <Card style={{ marginTop: 14 }}>
        <Text style={styles.sectionTitle}>Business Account</Text>
        <Text style={{ color: '#374151', fontWeight: '700', marginBottom: 8 }}>
          {currentTenantName}
        </Text>
        <Button
          label="Switch Business"
          variant="outline"
          onPress={() => router.push('/tenant')}
          fullWidth
        />
      </Card>

      {/* Info card */}
      <Card style={styles.infoCard}>
        <Text style={styles.infoTitle}>About This Profile</Text>
        <Text style={styles.infoText}>
          Your business details appear on invoices generated for shop orders.
          Make sure to add your name and contact info for professional invoices.
        </Text>
      </Card>

      {/* App info */}
      <View style={styles.appInfo}>
        <View style={styles.brandRow}>
          <BrandLogo size={38} />
        </View>
        <Text style={styles.appVersion}>Version 1.0.0</Text>
        <Text style={styles.appSub}>Offline-first • All data stored locally</Text>
        <Button
          label="Developer Details"
          variant="outline"
          onPress={() => router.push('/(tabs)/settings/developer')}
          style={styles.devBtn}
          fullWidth
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  content: { padding: 16, paddingBottom: 40 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    alignItems: 'center',
    paddingVertical: 24,
    marginBottom: 8,
  },
  avatarCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#0f4c81',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    shadowColor: '#0f4c81',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 8,
  },
  avatarText: {
    fontSize: 36,
    fontWeight: '800',
    color: '#fff',
  },
  headerName: {
    fontSize: 20,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 2,
  },
  headerBiz: {
    fontSize: 14,
    color: '#6b7280',
    fontWeight: '600',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#374151',
    marginBottom: 10,
    marginTop: 4,
  },
  infoCard: {
    backgroundColor: '#eff6ff',
    marginTop: 16,
  },
  infoTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1e40af',
    marginBottom: 6,
  },
  infoText: {
    fontSize: 13,
    color: '#3b82f6',
    lineHeight: 19,
  },
  appInfo: {
    alignItems: 'center',
    width: '100%',
    marginTop: 24,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
  },
  brandRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  devBtn: {
    marginTop: 14,
  },
  appVersion: {
    fontSize: 13,
    color: '#9ca3af',
    marginTop: 6,
    marginBottom: 2,
  },
  appSub: {
    fontSize: 12,
    color: '#9ca3af',
  },
});
