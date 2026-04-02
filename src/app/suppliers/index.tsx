import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  Alert,
  Modal,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import {
  Supplier,
  getAllSuppliers,
  createSupplier,
  updateSupplier,
  deleteSupplier,
} from '../../services/supplierService';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import EmptyState from '../../components/ui/EmptyState';

const defaultForm = {
  name: '',
  phone: '',
  address: '',
  openingBalance: '0',
  closingBalance: '0',
};

export default function SuppliersScreen() {
  const router = useRouter();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(false);
  const [modal, setModal] = useState(false);
  const [editTarget, setEditTarget] = useState<Supplier | null>(null);
  const [form, setForm] = useState(defaultForm);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setSuppliers(await getAllSuppliers());
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const openCreate = () => {
    setEditTarget(null);
    setForm(defaultForm);
    setModal(true);
  };

  const openEdit = (s: Supplier) => {
    setEditTarget(s);
    setForm({
      name: s.name,
      phone: s.phone ?? '',
      address: s.address ?? '',
      openingBalance: String(s.openingBalance ?? 0),
      closingBalance: String(s.balance ?? 0),
    });
    setModal(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      Alert.alert('Validation', 'Name required');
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
        await updateSupplier(editTarget.id, {
          name: form.name,
          phone: form.phone,
          address: form.address,
          openingBalance,
          balance: closingBalance,
        });
      } else {
        await createSupplier({
          name: form.name,
          phone: form.phone,
          address: form.address,
          openingBalance,
          balance: closingBalance,
        });
      }
      setModal(false);
      await load();
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not save supplier');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (s: Supplier) => {
    Alert.alert('Delete', `Delete ${s.name}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteSupplier(s.id);
            await load();
          } catch (e: any) {
            Alert.alert('Error', e?.message || 'Could not delete supplier');
          }
        },
      },
    ]);
  };

  const renderItem = ({ item }: { item: Supplier }) => (
    <Card>
      <View style={styles.row}>
        <TouchableOpacity
          style={styles.info}
          onPress={() => router.push(`/suppliers/${item.id}`)}
        >
          <Text style={styles.name}>{item.name}</Text>
          {item.phone ? (
            <Text style={styles.sub}>Phone: {item.phone}</Text>
          ) : null}
          {item.address ? (
            <Text style={styles.sub}>Address: {item.address}</Text>
          ) : null}
          <Text style={styles.openHint}>Open account history →</Text>
        </TouchableOpacity>
        <View style={styles.right}>
          <Text
            style={{
              color: item.balance === 0 ? '#16a34a' : item.balance > 0 ? '#dc2626' : '#1d4ed8',
              fontWeight: '700',
            }}
          >
            {item.balance === 0
              ? 'Clear'
              : item.balance > 0
              ? `You owe ₹${item.balance.toFixed(0)}`
              : `Supplier owes ₹${Math.abs(item.balance).toFixed(0)}`}
          </Text>
          <View style={styles.btns}>
            <TouchableOpacity style={styles.editBtn} onPress={() => openEdit(item)}>
              <Text style={styles.editBtnText}>Edit</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.delBtn} onPress={() => handleDelete(item)}>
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
        data={suppliers}
        keyExtractor={(i) => String(i.id)}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={load} />
        }
        ListHeaderComponent={
          <View style={styles.headerActions}>
            <Button
              label="Add Purchase"
              variant="outline"
              onPress={() => router.push('/purchases/create')}
              style={{ flex: 1, marginRight: 8 }}
            />
            <Button
              label="Purchase Records"
              variant="outline"
              onPress={() => router.push('/purchases')}
              style={{ flex: 1 }}
            />
          </View>
        }
        ListEmptyComponent={
          !loading ? (
            <EmptyState icon="truck-outline" title="No suppliers" subtitle="Tap '+' to add a supplier" />
          ) : null
        }
      />
      <TouchableOpacity style={styles.fab} onPress={openCreate}>
        <Text style={styles.fabText}>+</Text>
      </TouchableOpacity>
      <Modal visible={modal} transparent animationType="slide">
        <View style={styles.overlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>
              {editTarget ? 'Edit Supplier' : 'Add Supplier'}
            </Text>
            <Input label="Name *" value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} placeholder="Supplier name" />
            <Input label="Phone" value={form.phone} onChangeText={(v) => setForm({ ...form, phone: v })} keyboardType="phone-pad" placeholder="Phone number" />
            <Input label="Address" value={form.address} onChangeText={(v) => setForm({ ...form, address: v })} placeholder="Address" multiline />
            <Input
              label="Opening Balance (₹)"
              value={form.openingBalance}
              onChangeText={(v) => setForm({ ...form, openingBalance: v })}
              keyboardType="default"
              placeholder="e.g. 8000"
            />
            <Input
              label="Closing Balance (₹)"
              value={form.closingBalance}
              onChangeText={(v) => setForm({ ...form, closingBalance: v })}
              keyboardType="default"
              placeholder="e.g. 6000"
            />
            <Text style={styles.helpText}>
              For suppliers: positive means you owe supplier, negative means supplier owes you.
            </Text>
            <View style={styles.modalBtns}>
              <Button label="Cancel" variant="outline" onPress={() => setModal(false)} style={{ flex: 1, marginRight: 8 }} />
              <Button label={editTarget ? 'Update' : 'Add'} onPress={handleSave} loading={saving} style={{ flex: 1 }} />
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
  headerActions: { flexDirection: 'row', marginBottom: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  info: { flex: 1 },
  name: { fontSize: 16, fontWeight: '700', color: '#111827' },
  sub: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  openHint: { fontSize: 12, color: '#1d4ed8', fontWeight: '600', marginTop: 6 },
  right: { alignItems: 'flex-end', gap: 8 },
  btns: { flexDirection: 'row', gap: 6 },
  editBtn: { backgroundColor: '#dbeafe', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  editBtnText: { color: '#1e40af', fontSize: 12, fontWeight: '700' },
  delBtn: { backgroundColor: '#fee2e2', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  delBtnText: { color: '#991b1b', fontSize: 12, fontWeight: '700' },
  fab: {
    position: 'absolute', bottom: 24, right: 20,
    backgroundColor: '#1a56db', width: 58, height: 58,
    borderRadius: 29, alignItems: 'center', justifyContent: 'center',
    shadowColor: '#1a56db', shadowOpacity: 0.4, shadowRadius: 8, elevation: 8,
  },
  fabText: { color: '#fff', fontSize: 30, lineHeight: 34 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  modalBox: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, paddingBottom: 40 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#111827', marginBottom: 20 },
  helpText: {
    fontSize: 12,
    color: '#6b7280',
    marginBottom: 8,
    lineHeight: 18,
  },
  modalBtns: { flexDirection: 'row', marginTop: 8 },
});
