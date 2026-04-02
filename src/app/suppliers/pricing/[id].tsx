import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Alert,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import {
  useFocusEffect,
  useLocalSearchParams,
  useNavigation,
  useRouter,
} from 'expo-router';
import { getSupplierById, Supplier } from '../../../services/supplierService';
import {
  getSupplierVariantPriceRows,
  saveSupplierVariantPrices,
  VariantPricePreset,
  VariantPriceUpdate,
} from '../../../services/pricePresetService';
import { formatCurrency } from '../../../utils/formatCurrency';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';

export default function SupplierPricingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const navigation = useNavigation();
  const router = useRouter();
  const supplierId = Number(id);

  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [rows, setRows] = useState<VariantPricePreset[]>([]);
  const [draftPrices, setDraftPrices] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const targetSupplier = await getSupplierById(supplierId);
      setSupplier(targetSupplier);
      if (targetSupplier) {
        navigation.setOptions({ title: `${targetSupplier.name} Prices` });
        const priceRows = await getSupplierVariantPriceRows(supplierId);
        setRows(priceRows);
        setDraftPrices(
          priceRows.reduce<Record<number, string>>((acc, row) => {
            acc[row.variantId] =
              row.presetPrice === null ? '' : String(row.presetPrice);
            return acc;
          }, {})
        );
      }
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not load price presets');
      setSupplier(null);
    } finally {
      setLoading(false);
    }
  }, [supplierId]);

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

  const handleSave = async () => {
    if (!supplier) {
      return;
    }

    const updates: VariantPriceUpdate[] = [];
    for (const row of rows) {
      const raw = (draftPrices[row.variantId] ?? '').trim();
      if (!raw) {
        updates.push({ variantId: row.variantId, price: null });
        continue;
      }

      const parsed = Number(raw);
      if (!Number.isFinite(parsed) || parsed < 0) {
        Alert.alert(
          'Invalid Price',
          `Enter valid preset price for ${row.variantName}`
        );
        return;
      }
      updates.push({ variantId: row.variantId, price: parsed });
    }

    setSaving(true);
    try {
      await saveSupplierVariantPrices(supplier.id, updates);
      Alert.alert('Saved', 'Supplier-specific product prices updated');
      await load();
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not save preset prices');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loading}>
        <Text>Loading...</Text>
      </View>
    );
  }

  if (!supplier) {
    return (
      <View style={styles.loading}>
        <Text style={styles.notFound}>Supplier not found</Text>
        <Button label="Go Back" onPress={() => router.back()} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
      keyboardShouldPersistTaps="handled"
    >
      <Card>
        <Text style={styles.title}>Set Supplier-Specific Buying Prices</Text>
        <Text style={styles.subTitle}>
          These prices will auto-fill while creating purchases for {supplier.name}. You can still edit each line item when creating a purchase.
        </Text>
      </Card>

      {rows.length === 0 ? (
        <Card>
          <Text style={styles.emptyText}>No products found. Add products first.</Text>
        </Card>
      ) : (
        rows.map((row) => (
          <Card key={row.variantId} style={styles.rowCard}>
            <Text style={styles.variantName}>{row.variantName}</Text>
            <Text style={styles.variantSub}>
              {row.unit} · Base {formatCurrency(row.basePrice)}
            </Text>
            <Input
              label="Preset Cost Price (₹)"
              value={draftPrices[row.variantId] ?? ''}
              onChangeText={(value) =>
                setDraftPrices((prev) => ({ ...prev, [row.variantId]: value }))
              }
              keyboardType="decimal-pad"
              placeholder={`Base ${formatCurrency(row.basePrice)}`}
            />
            <View style={styles.rowActions}>
              <TouchableOpacity
                style={styles.actionBtn}
                onPress={() =>
                  setDraftPrices((prev) => ({
                    ...prev,
                    [row.variantId]: String(row.basePrice),
                  }))
                }
              >
                <Text style={styles.actionBtnText}>Use Base</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionBtn, styles.clearBtn]}
                onPress={() =>
                  setDraftPrices((prev) => ({ ...prev, [row.variantId]: '' }))
                }
              >
                <Text style={[styles.actionBtnText, styles.clearBtnText]}>Clear</Text>
              </TouchableOpacity>
            </View>
          </Card>
        ))
      )}

      <Button
        label="Save Preset Prices"
        onPress={handleSave}
        loading={saving}
        fullWidth
        style={{ marginBottom: 28 }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f3f4f6' },
  content: { padding: 16 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  notFound: { color: '#6b7280', marginBottom: 12 },
  title: { fontSize: 16, fontWeight: '800', color: '#111827' },
  subTitle: { fontSize: 13, color: '#6b7280', marginTop: 6, lineHeight: 18 },
  emptyText: { color: '#9ca3af', textAlign: 'center' },
  rowCard: { marginBottom: 8 },
  variantName: { fontSize: 14, fontWeight: '700', color: '#111827' },
  variantSub: { fontSize: 12, color: '#6b7280', marginTop: 3, marginBottom: 8 },
  rowActions: { flexDirection: 'row', gap: 8 },
  actionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#dbeafe',
  },
  actionBtnText: { color: '#1e40af', fontSize: 12, fontWeight: '700' },
  clearBtn: { backgroundColor: '#fee2e2' },
  clearBtnText: { color: '#991b1b' },
});
