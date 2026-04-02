import React, { useState, useCallback } from 'react';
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
import { useFocusEffect } from 'expo-router';
import { useVariantStore } from '../../store/variantStore';
import { ProductVariant } from '../../services/variantService';
import { formatCurrency } from '../../utils/formatCurrency';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import EmptyState from '../../components/ui/EmptyState';

const UNITS = ['litre', 'ml', 'kg', 'g', 'pcs', 'packet', 'crate'];
const defaultForm = { name: '', unit: 'litre', size: '', basePrice: '' };

export default function VariantsScreen() {
  const { variants, loading, fetchVariants, addVariant, editVariant, removeVariant } =
    useVariantStore();
  const [modal, setModal] = useState(false);
  const [editTarget, setEditTarget] = useState<ProductVariant | null>(null);
  const [form, setForm] = useState(defaultForm);
  const [saving, setSaving] = useState(false);

  useFocusEffect(
    useCallback(() => {
      fetchVariants();
    }, [])
  );

  const openCreate = () => {
    setEditTarget(null);
    setForm(defaultForm);
    setModal(true);
  };

  const openEdit = (v: ProductVariant) => {
    setEditTarget(v);
    setForm({
      name: v.name,
      unit: v.unit,
      size: v.size != null ? String(v.size) : '',
      basePrice: String(v.basePrice),
    });
    setModal(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      Alert.alert('Validation', 'Product name is required');
      return;
    }
    const basePrice = parseFloat(form.basePrice);
    if (isNaN(basePrice) || basePrice < 0) {
      Alert.alert('Validation', 'Enter a valid price');
      return;
    }
    setSaving(true);
    try {
      const data = {
        name: form.name.trim(),
        unit: form.unit,
        size: form.size ? parseFloat(form.size) : null,
        basePrice,
      };
      if (editTarget) {
        await editVariant(editTarget.id, data);
      } else {
        await addVariant(data);
      }
      setModal(false);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Could not save product');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (v: ProductVariant) => {
    Alert.alert('Delete Product', `Delete "${v.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await removeVariant(v.id);
          } catch (e: any) {
            Alert.alert('Error', e?.message || 'Could not delete product');
          }
        },
      },
    ]);
  };

  const renderItem = ({ item }: { item: ProductVariant }) => (
    <Card>
      <View style={styles.row}>
        <View style={styles.info}>
          <Text style={styles.name}>{item.name}</Text>
          <Text style={styles.sub}>
            {item.unit}
            {item.size ? ` · ${item.size}` : ''} · {formatCurrency(item.basePrice)}
          </Text>
        </View>
        <View style={styles.btns}>
          <TouchableOpacity style={styles.editBtn} onPress={() => openEdit(item)}>
            <Text style={styles.editBtnText}>Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.delBtn} onPress={() => handleDelete(item)}>
            <Text style={styles.delBtnText}>Del</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Card>
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={variants}
        keyExtractor={(i) => String(i.id)}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={fetchVariants} />
        }
        ListEmptyComponent={
          !loading ? (
            <EmptyState
              icon="cup-outline"
              title="No products yet"
              subtitle="Tap '+' to add your first product"
            />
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
              {editTarget ? 'Edit Product' : 'Add Product'}
            </Text>
            <Input
              label="Product Name *"
              value={form.name}
              onChangeText={(v) => setForm({ ...form, name: v })}
              placeholder="e.g. Amul Gold 500ml"
            />
            {/* Unit selector */}
            <Text style={styles.unitLabel}>Unit</Text>
            <View style={styles.unitChips}>
              {UNITS.map((u) => (
                <TouchableOpacity
                  key={u}
                  style={[styles.unitChip, form.unit === u && styles.unitChipActive]}
                  onPress={() => setForm({ ...form, unit: u })}
                >
                  <Text
                    style={[
                      styles.unitChipText,
                      form.unit === u && styles.unitChipTextActive,
                    ]}
                  >
                    {u}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <Input
              label="Size (optional)"
              value={form.size}
              onChangeText={(v) => setForm({ ...form, size: v })}
              keyboardType="decimal-pad"
              placeholder="e.g. 500"
            />
            <Input
              label="Base Price (₹) *"
              value={form.basePrice}
              onChangeText={(v) => setForm({ ...form, basePrice: v })}
              keyboardType="decimal-pad"
              placeholder="e.g. 26.00"
            />
            <View style={styles.modalBtns}>
              <Button
                label="Cancel"
                variant="outline"
                onPress={() => setModal(false)}
                style={{ flex: 1, marginRight: 8 }}
              />
              <Button
                label={editTarget ? 'Update' : 'Add Product'}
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
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  list: { padding: 16, paddingBottom: 90 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  info: { flex: 1 },
  name: { fontSize: 15, fontWeight: '700', color: '#111827' },
  sub: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  btns: { flexDirection: 'row', gap: 6 },
  editBtn: { backgroundColor: '#dbeafe', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8 },
  editBtnText: { color: '#1e40af', fontSize: 13, fontWeight: '700' },
  delBtn: { backgroundColor: '#fee2e2', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8 },
  delBtnText: { color: '#991b1b', fontSize: 13, fontWeight: '700' },
  fab: {
    position: 'absolute', bottom: 24, right: 20,
    backgroundColor: '#0f4c81', width: 58, height: 58,
    borderRadius: 29, alignItems: 'center', justifyContent: 'center',
    shadowColor: '#0f4c81', shadowOpacity: 0.4, shadowRadius: 8, elevation: 8,
  },
  fabText: { color: '#fff', fontSize: 30, lineHeight: 34 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  modalBox: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, paddingBottom: 40 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#111827', marginBottom: 20 },
  unitLabel: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 8 },
  unitChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  unitChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#d1d5db' },
  unitChipActive: { backgroundColor: '#0f4c81', borderColor: '#0f4c81' },
  unitChipText: { fontSize: 13, color: '#374151', fontWeight: '600' },
  unitChipTextActive: { color: '#fff' },
  modalBtns: { flexDirection: 'row', marginTop: 8 },
});
