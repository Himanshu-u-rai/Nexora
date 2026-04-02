import React, { useCallback, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import BrandLogo from '../../components/BrandLogo';
import { useGlobalStore } from '../../store/globalStore';

export default function TenantSelectionScreen() {
  const router = useRouter();
  const {
    tenants,
    currentTenantId,
    refreshTenants,
    setTenant,
    createTenantAndSelect,
    deleteTenant,
  } = useGlobalStore();

  const [refreshing, setRefreshing] = useState(false);
  const [newTenantName, setNewTenantName] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [tenantToDelete, setTenantToDelete] = useState<{
    id: number;
    name: string;
  } | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    await refreshTenants();
  }, [refreshTenants]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  };

  const handleSelect = async (tenantId: number) => {
    try {
      await setTenant(tenantId);
      router.replace('/(tabs)/dashboard');
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not switch business');
    }
  };

  const handleCreate = async () => {
    if (!newTenantName.trim()) {
      Alert.alert('Validation', 'Business name is required');
      return;
    }

    setSaving(true);
    try {
      await createTenantAndSelect(newTenantName);
      setNewTenantName('');
      router.replace('/(tabs)/dashboard');
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not create business');
    } finally {
      setSaving(false);
    }
  };

  const openDeleteModal = (tenantId: number, tenantName: string) => {
    if (tenants.length <= 1) {
      Alert.alert(
        'Cannot Delete',
        'At least one business account must remain in the app.'
      );
      return;
    }

    setTenantToDelete({ id: tenantId, name: tenantName });
    setDeleteConfirmText('');
    setDeleteModalVisible(true);
  };

  const closeDeleteModal = (force = false) => {
    if (deleting && !force) {
      return;
    }
    setDeleteModalVisible(false);
    setDeleteConfirmText('');
    setTenantToDelete(null);
  };

  const canDeleteConfirm =
    tenantToDelete != null && deleteConfirmText.trim() === tenantToDelete.name;

  const handleDeleteTenant = async () => {
    if (!tenantToDelete) {
      return;
    }

    if (!canDeleteConfirm) {
      Alert.alert(
        'Confirmation Required',
        'Type the exact business name to confirm deletion.'
      );
      return;
    }

    setDeleting(true);
    try {
      await deleteTenant(tenantToDelete.id);
      closeDeleteModal(true);
      Alert.alert('Deleted', 'Business account deleted permanently.');
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not delete business account');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <View style={styles.container}>
      <FlatList
        data={tenants}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListHeaderComponent={
          <Card style={styles.headerCard}>
            <BrandLogo
              size={40}
              subtitle="Manage independent business accounts"
              style={styles.brandBlock}
            />
            <Text style={styles.headerTitle}>Business Accounts</Text>
            <Text style={styles.headerSub}>
              Select an existing business or create a new one.
            </Text>
            <Input
              label="New Business Name"
              value={newTenantName}
              onChangeText={setNewTenantName}
              placeholder="e.g. Sunrise Trading Co."
            />
            <Button
              label="Create Business"
              onPress={handleCreate}
              loading={saving}
              fullWidth
            />
          </Card>
        }
        renderItem={({ item }) => {
          const selected = item.id === currentTenantId;
          return (
            <Card style={[styles.tenantCard, selected && styles.selectedCard]}>
              <View style={styles.tenantRow}>
                <View style={styles.tenantInfo}>
                  <Text style={styles.tenantName}>{item.name}</Text>
                  <Text style={styles.tenantMeta}>Business ID: #{item.id}</Text>
                </View>
                <View style={styles.tenantActions}>
                  <TouchableOpacity
                    onPress={() => handleSelect(item.id)}
                    style={[styles.actionChip, styles.useChip]}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.useChipText}>
                      {selected ? 'Selected' : 'Use'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => openDeleteModal(item.id, item.name)}
                    style={[styles.actionChip, styles.deleteChip]}
                    activeOpacity={0.8}
                    disabled={saving || deleting}
                  >
                    <Text style={styles.deleteChipText}>Delete</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </Card>
          );
        }}
        ListEmptyComponent={
          <Card>
            <Text style={styles.emptyText}>No business account found yet</Text>
          </Card>
        }
      />

      <Modal
        visible={deleteModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => closeDeleteModal()}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Delete Business Account?</Text>
            <Text style={styles.modalBody}>
              This action permanently deletes all shops, products, orders,
              purchases, invoices, and transactions for this business.
            </Text>
            {tenantToDelete ? (
              <Text style={styles.modalTarget}>{tenantToDelete.name}</Text>
            ) : null}
            {tenantToDelete?.id === currentTenantId ? (
              <Text style={styles.modalNote}>
                You are deleting the active business. The app will switch to one
                of the remaining businesses.
              </Text>
            ) : null}

            <Input
              label={`Type "${tenantToDelete?.name ?? ''}" to confirm`}
              value={deleteConfirmText}
              onChangeText={setDeleteConfirmText}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder={tenantToDelete?.name ?? ''}
            />

            <View style={styles.modalActions}>
              <Button
                label="Cancel"
                variant="outline"
                onPress={closeDeleteModal}
                style={styles.modalButton}
                disabled={deleting}
              />
              <Button
                label="Delete Permanently"
                variant="danger"
                onPress={handleDeleteTenant}
                style={styles.modalButton}
                disabled={!canDeleteConfirm}
                loading={deleting}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f3f4f6' },
  list: { padding: 16, paddingBottom: 24 },
  headerCard: { marginBottom: 10 },
  brandBlock: { marginBottom: 8 },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#111827' },
  headerSub: { fontSize: 13, color: '#6b7280', marginTop: 4, marginBottom: 12 },
  tenantCard: { marginBottom: 8 },
  selectedCard: { borderWidth: 1.5, borderColor: '#1a56db' },
  tenantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tenantInfo: { flex: 1, paddingRight: 10 },
  tenantActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  tenantName: { fontSize: 15, fontWeight: '700', color: '#111827' },
  tenantMeta: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  emptyText: { color: '#6b7280', textAlign: 'center' },
  actionChip: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
  },
  useChip: {
    borderColor: '#93c5fd',
    backgroundColor: '#eff6ff',
  },
  deleteChip: {
    borderColor: '#fecaca',
    backgroundColor: '#fef2f2',
  },
  useChipText: {
    fontSize: 12,
    color: '#1d4ed8',
    fontWeight: '700',
  },
  deleteChipText: {
    fontSize: 12,
    color: '#b91c1c',
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(17, 24, 39, 0.55)',
    padding: 20,
    justifyContent: 'center',
  },
  modalCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 16,
  },
  modalTitle: {
    fontSize: 18,
    color: '#111827',
    fontWeight: '800',
  },
  modalBody: {
    marginTop: 8,
    color: '#4b5563',
    fontSize: 13,
    lineHeight: 20,
  },
  modalTarget: {
    marginTop: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: '#fee2e2',
    color: '#991b1b',
    fontWeight: '700',
    fontSize: 14,
  },
  modalNote: {
    marginTop: 8,
    fontSize: 12,
    color: '#7c2d12',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  modalButton: {
    flex: 1,
  },
});
