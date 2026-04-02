import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Modal,
  Alert,
  RefreshControl,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useShopStore } from '../../../store/shopStore';
import { Shop } from '../../../services/shopService';
import { formatCurrency } from '../../../utils/formatCurrency';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import EmptyState from '../../../components/ui/EmptyState';

const defaultForm = {
  name: '',
  contactName: '',
  phone: '',
  address: '',
  openingBalance: '0',
  closingBalance: '0',
};

export default function ShopsScreen() {
  const router = useRouter();
  const { shops, loading, fetchShops, addShop, editShop, removeShop } =
    useShopStore();
  const [modalVisible, setModalVisible] = useState(false);
  const [editTarget, setEditTarget] = useState<Shop | null>(null);
  const [form, setForm] = useState(defaultForm);
  const [saving, setSaving] = useState(false);

  useFocusEffect(
    useCallback(() => {
      fetchShops();
    }, [])
  );

  const openCreate = () => {
    setEditTarget(null);
    setForm(defaultForm);
    setModalVisible(true);
  };

  const openEdit = (shop: Shop) => {
    setEditTarget(shop);
    setForm({
      name: shop.name,
      contactName: shop.contactName ?? '',
      phone: shop.phone ?? '',
      address: shop.address ?? '',
      openingBalance: String(shop.openingBalance ?? 0),
      closingBalance: String(shop.balance ?? 0),
    });
    setModalVisible(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      Alert.alert('Validation', 'Shop name is required');
      return;
    }

    const openingBalance = Number.parseFloat(form.openingBalance.trim() || '0');
    const closingBalance = Number.parseFloat(form.closingBalance.trim() || '0');
    if (!Number.isFinite(openingBalance) || !Number.isFinite(closingBalance)) {
      Alert.alert('Validation', 'Opening and closing balance must be valid numbers');
      return;
    }

    setSaving(true);
    try {
      if (editTarget) {
        await editShop(editTarget.id, {
          name: form.name,
          contactName: form.contactName,
          phone: form.phone,
          address: form.address,
          openingBalance,
          balance: closingBalance,
        });
      } else {
        await addShop({
          name: form.name,
          contactName: form.contactName,
          phone: form.phone,
          address: form.address,
          openingBalance,
          balance: closingBalance,
        });
      }
      setModalVisible(false);
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not save shop');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (shop: Shop) => {
    Alert.alert('Delete Shop', `Delete "${shop.name}"? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await removeShop(shop.id);
          } catch (e: any) {
            Alert.alert('Error', e?.message || 'Could not delete shop');
          }
        },
      },
    ]);
  };

  const renderItem = ({ item }: { item: Shop }) => (
    <Card>
      <View style={styles.shopRow}>
        <TouchableOpacity
          style={styles.shopInfo}
          onPress={() => router.push(`/(tabs)/shops/${item.id}`)}
        >
          <Text style={styles.shopName}>{item.name}</Text>
          {item.phone ? (
            <Text style={styles.shopSub}>Phone: {item.phone}</Text>
          ) : null}
          {item.contactName ? (
            <Text style={styles.shopSub}>Retailer: {item.contactName}</Text>
          ) : null}
          {item.address ? (
            <Text style={styles.shopSub}>Address: {item.address}</Text>
          ) : null}
          <Text style={styles.openHint}>Open account history →</Text>
        </TouchableOpacity>
        <View style={styles.shopRight}>
          {(() => {
            const isClear = item.balance === 0;
            const isReceivable = item.balance > 0;
            const label = isClear
              ? 'Clear'
              : isReceivable
              ? `Owes ${formatCurrency(item.balance)}`
              : `You owe ${formatCurrency(Math.abs(item.balance))}`;
            const color = isClear ? '#16a34a' : isReceivable ? '#dc2626' : '#d97706';
            return (
          <Text
            style={[
              styles.balance,
              { color },
            ]}
          >
            {label}
          </Text>
            );
          })()}
          <View style={styles.shopBtns}>
            <TouchableOpacity
              style={styles.editBtn}
              onPress={() => openEdit(item)}
            >
              <Text style={styles.editBtnText}>Edit</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.delBtn}
              onPress={() => handleDelete(item)}
            >
              <Text style={styles.delBtnText}>Del</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Card>
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={shops}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={fetchShops} />
        }
        ListEmptyComponent={
          !loading ? (
            <EmptyState
              icon="store-outline"
              title="No shops yet"
              subtitle="Tap '+' below to add your first shop"
            />
          ) : null
        }
      />

      <TouchableOpacity style={styles.fab} onPress={openCreate}>
        <Text style={styles.fabText}>+</Text>
      </TouchableOpacity>

      <Modal visible={modalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>
              {editTarget ? 'Edit Shop' : 'Add Shop'}
            </Text>
            <Input
              label="Shop Name *"
              value={form.name}
              onChangeText={(v) => setForm({ ...form, name: v })}
              placeholder="e.g. Sharma Grocery"
            />
            <Input
              label="Retailer Name"
              value={form.contactName}
              onChangeText={(v) => setForm({ ...form, contactName: v })}
              placeholder="e.g. Rajesh Sharma"
            />
            <Input
              label="Phone"
              value={form.phone}
              onChangeText={(v) => setForm({ ...form, phone: v })}
              keyboardType="phone-pad"
              placeholder="e.g. 9876543210"
            />
            <Input
              label="Address"
              value={form.address}
              onChangeText={(v) => setForm({ ...form, address: v })}
              placeholder="e.g. Main Market, Block A"
              multiline
            />
            <Input
              label="Opening Balance (₹)"
              value={form.openingBalance}
              onChangeText={(v) => setForm({ ...form, openingBalance: v })}
              keyboardType="default"
              placeholder="e.g. 12000"
            />
            <Input
              label="Closing Balance (₹)"
              value={form.closingBalance}
              onChangeText={(v) => setForm({ ...form, closingBalance: v })}
              keyboardType="default"
              placeholder="e.g. 9500"
            />
            <Text style={styles.helpText}>
              For shops: positive means the shop owes you, negative means you owe the shop.
            </Text>
            <View style={styles.modalBtns}>
              <Button
                label="Cancel"
                variant="outline"
                onPress={() => setModalVisible(false)}
                style={{ flex: 1, marginRight: 8 }}
              />
              <Button
                label={editTarget ? 'Update' : 'Add Shop'}
                onPress={handleSave}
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
  container: { flex: 1, backgroundColor: '#f3f4f6' },
  list: { padding: 16, paddingBottom: 90 },
  shopRow: { flexDirection: 'row', justifyContent: 'space-between' },
  shopInfo: { flex: 1 },
  shopName: { fontSize: 16, fontWeight: '700', color: '#111827', marginBottom: 4 },
  shopSub: { fontSize: 13, color: '#6b7280', marginBottom: 2 },
  openHint: { fontSize: 12, color: '#1d4ed8', fontWeight: '600', marginTop: 6 },
  shopRight: { alignItems: 'flex-end', justifyContent: 'space-between' },
  balance: { fontSize: 13, fontWeight: '700', marginBottom: 8 },
  shopBtns: { flexDirection: 'row', gap: 6 },
  editBtn: {
    backgroundColor: '#dbeafe',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  editBtnText: { color: '#1e40af', fontSize: 13, fontWeight: '700' },
  delBtn: {
    backgroundColor: '#fee2e2',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  delBtnText: { color: '#991b1b', fontSize: 13, fontWeight: '700' },
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 20,
    backgroundColor: '#1a56db',
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#1a56db',
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 8,
  },
  fabText: { color: '#fff', fontSize: 30, lineHeight: 34 },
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
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 20,
  },
  helpText: {
    fontSize: 12,
    color: '#6b7280',
    marginBottom: 8,
    lineHeight: 18,
  },
  modalBtns: { flexDirection: 'row', marginTop: 8 },
});
