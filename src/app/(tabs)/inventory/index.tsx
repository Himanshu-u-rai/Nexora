import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  Alert,
  TouchableOpacity,
  Modal,
  RefreshControl,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useInventoryStore } from '../../../store/inventoryStore';
import {
  InventoryItem,
  addStock,
  discardStock,
  setLowStockThreshold,
} from '../../../services/inventoryService';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import EmptyState from '../../../components/ui/EmptyState';
import Badge from '../../../components/ui/Badge';

type ModalState = {
  visible: boolean;
  item: InventoryItem | null;
  type: 'add' | 'threshold' | 'discard';
};

export default function InventoryScreen() {
  const router = useRouter();
  const { inventory, lowStockItems, loading, fetchInventory, fetchLowStock } =
    useInventoryStore();
  const [modal, setModal] = useState<ModalState>({
    visible: false,
    item: null,
    type: 'add',
  });
  const [inputValue, setInputValue] = useState('');
  const [discardReason, setDiscardReason] = useState('Expired/Old stock');
  const [discardNote, setDiscardNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState<'all' | 'low'>('all');

  const load = async () => {
    await fetchInventory();
    await fetchLowStock();
  };

  useFocusEffect(
    useCallback(() => {
      load();
    }, [])
  );

  const openAdd = (item: InventoryItem) => {
    setModal({ visible: true, item, type: 'add' });
    setInputValue('');
    setDiscardReason('Expired/Old stock');
    setDiscardNote('');
  };

  const openThreshold = (item: InventoryItem) => {
    setModal({ visible: true, item, type: 'threshold' });
    setInputValue(String(item.lowStockThreshold));
    setDiscardReason('Expired/Old stock');
    setDiscardNote('');
  };

  const openDiscard = (item: InventoryItem) => {
    setModal({ visible: true, item, type: 'discard' });
    setInputValue('');
    setDiscardReason('Expired/Old stock');
    setDiscardNote('');
  };

  const handleSubmit = async () => {
    if (!modal.item) return;

    const val = parseInt(inputValue, 10);
    if (modal.type === 'threshold') {
      if (isNaN(val) || val < 0) {
        Alert.alert('Invalid', 'Enter a valid threshold (0 or more)');
        return;
      }
    } else {
      if (isNaN(val) || val <= 0) {
        Alert.alert('Invalid', 'Enter a valid quantity greater than 0');
        return;
      }
    }

    if (modal.type === 'discard' && !discardReason.trim()) {
      Alert.alert('Invalid', 'Please add a discard reason');
      return;
    }

    setSaving(true);
    try {
      if (modal.type === 'add') {
        await addStock(modal.item.variantId, val);
      } else if (modal.type === 'discard') {
        await discardStock(
          modal.item.variantId,
          val,
          discardReason,
          discardNote
        );
      } else {
        await setLowStockThreshold(modal.item.variantId, val);
      }
      setModal({ visible: false, item: null, type: 'add' });
      setInputValue('');
      setDiscardReason('Expired/Old stock');
      setDiscardNote('');
      await load();
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Operation failed');
    } finally {
      setSaving(false);
    }
  };

  const displayData = filter === 'low' ? lowStockItems : inventory;

  const renderItem = ({ item }: { item: InventoryItem }) => {
    const isLow = item.stock < item.lowStockThreshold;
    return (
      <Card>
        <View style={styles.itemRow}>
          <View style={styles.itemInfo}>
            <Text style={styles.itemName}>{item.variantName}</Text>
            <Text style={styles.itemUnit}>{item.unit}</Text>
          </View>
          <View style={styles.itemRight}>
            <Text
              style={[styles.stock, { color: isLow ? '#dc2626' : '#16a34a' }]}
            >
              {item.stock}
            </Text>
            {isLow && <Badge label="Low Stock" color="red" />}
          </View>
        </View>
        <View style={styles.itemActions}>
          <TouchableOpacity
            style={styles.smallBtn}
            onPress={() => openAdd(item)}
          >
            <Text style={styles.smallBtnText}>+ Add Stock</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.smallBtnDanger}
            onPress={() => openDiscard(item)}
          >
            <Text style={styles.smallBtnDangerText}>- Discard</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.smallBtnGray}
            onPress={() => openThreshold(item)}
          >
            <Text style={styles.smallBtnGrayText}>
              ⚙️ Threshold: {item.lowStockThreshold}
            </Text>
          </TouchableOpacity>
        </View>
      </Card>
    );
  };

  return (
    <View style={styles.container}>
      {/* Filter Tabs */}
      <View style={styles.filterTabs}>
        <TouchableOpacity
          style={[styles.filterTab, filter === 'all' && styles.filterTabActive]}
          onPress={() => setFilter('all')}
        >
          <Text
            style={[
              styles.filterTabText,
              filter === 'all' && styles.filterTabTextActive,
            ]}
          >
            All ({inventory.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.filterTab, filter === 'low' && styles.filterTabActive]}
          onPress={() => setFilter('low')}
        >
          <Text
            style={[
              styles.filterTabText,
              filter === 'low' && styles.filterTabTextActive,
            ]}
          >
            Low Stock ({lowStockItems.length})
          </Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={displayData}
        keyExtractor={(item) => String(item.variantId)}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={load} />
        }
        ListHeaderComponent={
          <View style={styles.actionBar}>
            <TouchableOpacity
              style={styles.manageBtn}
              onPress={() => router.push('/variants' as any)}
            >
              <MaterialCommunityIcons
                name="cup-outline"
                size={24}
                color="#0f4c81"
                style={styles.manageBtnIcon}
              />
              <View>
                <Text style={styles.manageBtnTitle}>Manage Products</Text>
                <Text style={styles.manageBtnSub}>Add, edit, or remove product variants</Text>
              </View>
              <Text style={styles.manageBtnArrow}>›</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.purchaseBtn}
              onPress={() => router.push('/purchases/create' as any)}
            >
              <MaterialCommunityIcons
                name="truck-outline"
                size={24}
                color="#16a34a"
                style={styles.manageBtnIcon}
              />
              <View>
                <Text style={styles.purchaseBtnTitle}>Record Purchase</Text>
                <Text style={styles.manageBtnSub}>Buy stock from supplier</Text>
              </View>
              <Text style={styles.manageBtnArrow}>›</Text>
            </TouchableOpacity>
          </View>
        }
        ListEmptyComponent={
          !loading ? (
            <View>
              <EmptyState
                icon="package-variant-closed"
                title="No inventory data"
                subtitle="Add products first, then purchase stock from suppliers"
              />
              <Button
                label="Add Your First Product"
                onPress={() => router.push('/variants' as any)}
                fullWidth
                style={{ marginTop: 16 }}
              />
            </View>
          ) : null
        }
      />

      {/* FAB — Add Product */}
      <TouchableOpacity
        style={styles.fab}
        onPress={() => router.push('/variants' as any)}
      >
        <Text style={styles.fabText}>+</Text>
      </TouchableOpacity>

      {/* Modal */}
      <Modal visible={modal.visible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>
              {modal.type === 'add'
                ? 'Add Stock'
                : modal.type === 'discard'
                ? 'Discard Stock'
                : 'Set Threshold'}
            </Text>
            <Text style={styles.modalSubtitle}>
              {modal.item?.variantName}
            </Text>
            <Input
              label={
                modal.type === 'add'
                  ? 'Quantity to Add'
                  : modal.type === 'discard'
                  ? 'Quantity to Discard'
                  : 'Low Stock Threshold'
              }
              value={inputValue}
              onChangeText={setInputValue}
              keyboardType="number-pad"
              placeholder="Enter number"
            />
            {modal.type === 'discard' ? (
              <>
                <Input
                  label="Discard Reason"
                  value={discardReason}
                  onChangeText={setDiscardReason}
                  placeholder="e.g. Expired, leaked, damaged"
                />
                <Input
                  label="Note (Optional)"
                  value={discardNote}
                  onChangeText={setDiscardNote}
                  placeholder="Any extra detail"
                />
              </>
            ) : null}
            <View style={styles.modalBtns}>
              <Button
                label="Cancel"
                variant="outline"
                onPress={() =>
                  setModal({ visible: false, item: null, type: 'add' })
                }
                style={{ flex: 1, marginRight: 8 }}
              />
              <Button
                label={modal.type === 'discard' ? 'Discard' : 'Confirm'}
                onPress={handleSubmit}
                variant={modal.type === 'discard' ? 'danger' : 'primary'}
                loading={saving}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  filterTabs: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
    padding: 12,
    gap: 8,
  },
  filterTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
  },
  filterTabActive: { backgroundColor: '#0f4c81' },
  filterTabText: { fontSize: 13, fontWeight: '700', color: '#6b7280' },
  filterTabTextActive: { color: '#fff' },
  list: { padding: 16 },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  itemInfo: { flex: 1 },
  itemName: { fontSize: 15, fontWeight: '700', color: '#111827' },
  itemUnit: { fontSize: 12, color: '#9ca3af', marginTop: 2 },
  itemRight: { alignItems: 'flex-end', gap: 4 },
  stock: { fontSize: 24, fontWeight: '800' },
  itemActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  smallBtn: {
    backgroundColor: '#dbeafe',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  smallBtnText: { color: '#1e40af', fontSize: 13, fontWeight: '700' },
  smallBtnDanger: {
    backgroundColor: '#fee2e2',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  smallBtnDangerText: { color: '#b91c1c', fontSize: 13, fontWeight: '700' },
  smallBtnGray: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  smallBtnGrayText: { color: '#6b7280', fontSize: 12, fontWeight: '600' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalBox: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 24,
    paddingBottom: 40,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#111827', marginBottom: 4 },
  modalSubtitle: { fontSize: 14, color: '#6b7280', marginBottom: 16 },
  modalBtns: { flexDirection: 'row', marginTop: 8 },
  actionBar: { marginBottom: 12 },
  manageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1.5,
    borderColor: '#dbeafe',
    gap: 12,
  },
  manageBtnIcon: {},
  manageBtnTitle: { fontSize: 14, fontWeight: '700', color: '#0f4c81' },
  manageBtnSub: { fontSize: 11, color: '#9ca3af', marginTop: 1 },
  manageBtnArrow: { fontSize: 24, color: '#9ca3af', marginLeft: 'auto' },
  purchaseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1.5,
    borderColor: '#dcfce7',
    gap: 12,
  },
  purchaseBtnTitle: { fontSize: 14, fontWeight: '700', color: '#16a34a' },
  fab: {
    position: 'absolute', bottom: 24, right: 20,
    backgroundColor: '#0f4c81', width: 58, height: 58,
    borderRadius: 29, alignItems: 'center', justifyContent: 'center',
    shadowColor: '#0f4c81', shadowOpacity: 0.4, shadowRadius: 8, elevation: 8,
  },
  fabText: { color: '#fff', fontSize: 30, lineHeight: 34 },
});
