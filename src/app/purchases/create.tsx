import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Alert,
  TouchableOpacity,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { getAllSuppliers, Supplier } from '../../services/supplierService';
import { createPurchase } from '../../services/purchaseService';
import { getAllVariants } from '../../services/variantService';
import { ProductVariant } from '../../services/variantService';
import { getSupplierVariantPriceMap } from '../../services/pricePresetService';
import { formatCurrency } from '../../utils/formatCurrency';
import { todayISO, formatDate } from '../../utils/formatDate';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import dayjs from 'dayjs';

const SUPPLIER_DOCS_DIR = `${FileSystem.documentDirectory}supplier_docs/`;

type CartItem = {
  variant: ProductVariant;
  quantity: string;
  price: string;
};

async function ensureDocDir() {
  const info = await FileSystem.getInfoAsync(SUPPLIER_DOCS_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(SUPPLIER_DOCS_DIR, { intermediates: true });
  }
}

export default function CreatePurchaseScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ supplierId?: string }>();

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [selectedSupplierId, setSelectedSupplierId] = useState<number | null>(
    params.supplierId ? Number(params.supplierId) : null
  );
  const [supplierPriceMap, setSupplierPriceMap] = useState<Record<number, number>>({});
  const [date, setDate] = useState(todayISO());
  const [cart, setCart] = useState<CartItem[]>([]);
  const [invoiceUri, setInvoiceUri] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      setSuppliers(await getAllSuppliers());
      setVariants(await getAllVariants());
    })();
  }, []);

  useEffect(() => {
    let mounted = true;

    const loadPresetPrices = async () => {
      if (!selectedSupplierId) {
        if (mounted) {
          setSupplierPriceMap({});
        }
        return;
      }

      try {
        const priceMap = await getSupplierVariantPriceMap(selectedSupplierId);
        if (!mounted) {
          return;
        }

        setSupplierPriceMap(priceMap);
        setCart((prev) =>
          prev.map((item) => {
            const presetPrice = priceMap[item.variant.id];
            if (presetPrice === undefined) {
              return item;
            }
            return { ...item, price: String(presetPrice) };
          })
        );
      } catch {
        if (mounted) {
          setSupplierPriceMap({});
        }
      }
    };

    loadPresetPrices();
    return () => {
      mounted = false;
    };
  }, [selectedSupplierId]);

  const addToCart = (v: ProductVariant) => {
    if (cart.some((c) => c.variant.id === v.id)) return;
    const presetPrice = supplierPriceMap[v.id];
    setCart([
      ...cart,
      {
        variant: v,
        quantity: '1',
        price: String(presetPrice ?? v.basePrice),
      },
    ]);
  };

  const removeFromCart = (id: number) => setCart(cart.filter((c) => c.variant.id !== id));
  const updateQty = (id: number, qty: string) => {
    setCart(cart.map((c) => (c.variant.id === id ? { ...c, quantity: qty } : c)));
  };
  const updatePrice = (id: number, price: string) => {
    setCart(cart.map((c) => (c.variant.id === id ? { ...c, price } : c)));
  };
  const getQtyNum = (c: CartItem) => { const n = parseInt(c.quantity); return isNaN(n) ? 0 : n; };
  const getPriceNum = (c: CartItem) => { const p = parseFloat(c.price); return isNaN(p) ? 0 : p; };

  const pickImage = async () => {
    await ensureDocDir();
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
    });
    if (!result.canceled) {
      const src = result.assets[0].uri;
      const ext = src.split('.').pop();
      const dest = `${SUPPLIER_DOCS_DIR}doc_${Date.now()}.${ext}`;
      await FileSystem.copyAsync({ from: src, to: dest });
      setInvoiceUri(dest);
    }
  };

  const pickDocument = async () => {
    await ensureDocDir();
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'image/*'],
      copyToCacheDirectory: true,
    });
    if (!result.canceled && result.assets && result.assets[0]) {
      const src = result.assets[0].uri;
      const ext = result.assets[0].name?.split('.').pop() ?? 'pdf';
      const dest = `${SUPPLIER_DOCS_DIR}doc_${Date.now()}.${ext}`;
      await FileSystem.copyAsync({ from: src, to: dest });
      setInvoiceUri(dest);
    }
  };

  const total = cart.reduce((s, c) => s + getQtyNum(c) * getPriceNum(c), 0);

  const handleSave = async () => {
    if (!selectedSupplierId) {
      Alert.alert('Validation', 'Select a supplier');
      return;
    }
    if (cart.length === 0) {
      Alert.alert('Validation', 'Add at least one item');
      return;
    }
    const hasInvalidQty = cart.some((item) => getQtyNum(item) <= 0);
    if (hasInvalidQty) {
      Alert.alert('Validation', 'All quantities must be greater than 0');
      return;
    }
    const hasInvalidPrice = cart.some((item) => getPriceNum(item) < 0);
    if (hasInvalidPrice) {
      Alert.alert('Validation', 'Item price cannot be negative');
      return;
    }
    setSaving(true);
    try {
      const id = await createPurchase({
        supplierId: selectedSupplierId,
        date,
        invoiceUri,
        items: cart.map((c) => ({
          variantId: c.variant.id,
          quantity: getQtyNum(c),
          price: getPriceNum(c),
        })),
      });
      Alert.alert('Purchase Saved', `Purchase #${id} recorded`, [
        { text: 'OK', onPress: () => router.back() },
      ]);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Could not save purchase');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {/* Select Supplier */}
      <Text style={styles.sectionTitle}>1. Select Supplier</Text>
      <Card>
        {suppliers.length === 0 ? (
          <Text style={styles.emptyText}>No suppliers. Add suppliers first.</Text>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.chips}>
              {suppliers.map((s) => (
                <TouchableOpacity
                  key={s.id}
                  style={[styles.chip, selectedSupplierId === s.id && styles.chipActive]}
                  onPress={() => setSelectedSupplierId(s.id)}
                >
                  <Text style={[styles.chipText, selectedSupplierId === s.id && styles.chipTextActive]}>
                    {s.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
        )}
        {selectedSupplierId ? (
          <Text style={styles.presetHint}>
            Preset prices for this supplier auto-fill cost prices.
          </Text>
        ) : null}
      </Card>

      {/* Date */}
      <Text style={styles.sectionTitle}>2. Date</Text>
      <Card>
        <View style={styles.dateRow}>
          {[
            { label: 'Today', value: todayISO() },
            { label: 'Yesterday', value: dayjs().subtract(1, 'day').format('YYYY-MM-DD') },
          ].map((d) => (
            <TouchableOpacity
              key={d.value}
              style={[styles.chip, date === d.value && styles.chipActive]}
              onPress={() => setDate(d.value)}
            >
              <Text style={[styles.chipText, date === d.value && styles.chipTextActive]}>
                {d.label}
              </Text>
            </TouchableOpacity>
          ))}
          <Text style={styles.dateLabel}>{formatDate(date)}</Text>
        </View>
        <Input
          label="Or enter date manually"
          value={date}
          onChangeText={setDate}
          placeholder="YYYY-MM-DD"
        />
      </Card>

      {/* Products */}
      <Text style={styles.sectionTitle}>3. Products Purchased</Text>
      <Card>
        {variants.map((v) => {
          const inCart = cart.some((c) => c.variant.id === v.id);
          return (
            <TouchableOpacity
              key={v.id}
              style={[styles.variantRow, inCart && styles.variantRowActive]}
              onPress={() => (inCart ? removeFromCart(v.id) : addToCart(v))}
            >
              <View>
                <Text style={styles.variantName}>{v.name}</Text>
                <Text style={styles.variantSub}>{v.unit} · {formatCurrency(v.basePrice)}</Text>
              </View>
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#0f4c81' }}>
                {inCart ? 'Added' : 'Add'}
              </Text>
            </TouchableOpacity>
          );
        })}
      </Card>

      {/* Cart */}
      {cart.map((item) => (
        <Card key={item.variant.id} style={styles.cartCard}>
          <View style={styles.cartHeader}>
            <Text style={styles.cartName}>{item.variant.name}</Text>
            <TouchableOpacity onPress={() => removeFromCart(item.variant.id)}>
              <Text style={styles.removeBtn}>✕</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.cartInputs}>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Input label="Qty" value={item.quantity} onChangeText={(v) => updateQty(item.variant.id, v)} keyboardType="number-pad" />
            </View>
            <View style={{ flex: 1 }}>
              <Input label="Cost Price (₹)" value={item.price} onChangeText={(v) => updatePrice(item.variant.id, v)} keyboardType="decimal-pad" />
            </View>
          </View>
          <Text style={styles.subtotal}>Subtotal: {formatCurrency(getQtyNum(item) * getPriceNum(item))}</Text>
        </Card>
      ))}

      {/* Invoice Attachment */}
      <Text style={styles.sectionTitle}>4. Attach Invoice (Optional)</Text>
      <Card>
        <View style={styles.attachRow}>
          <Button label="Attach Image" variant="outline" onPress={pickImage} style={{ flex: 1, marginRight: 8 }} />
          <Button label="Attach PDF" variant="outline" onPress={pickDocument} style={{ flex: 1 }} />
        </View>
        {invoiceUri ? (
          <Text style={styles.attachedText}>Attached: {invoiceUri.split('/').pop()}</Text>
        ) : null}
      </Card>

      {/* Total + Save */}
      {cart.length > 0 && (
        <Card style={styles.totalCard}>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total Cost</Text>
            <Text style={styles.totalValue}>{formatCurrency(total)}</Text>
          </View>
        </Card>
      )}

      <Button label="Save Purchase" onPress={handleSave} loading={saving} fullWidth style={{ marginBottom: 30 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  content: { padding: 16 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#374151', marginBottom: 10, marginTop: 8 },
  emptyText: { color: '#9ca3af', textAlign: 'center' },
  presetHint: { color: '#1d4ed8', fontSize: 12, marginTop: 8, fontWeight: '600' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  dateLabel: { fontSize: 13, color: '#6b7280', marginLeft: 8 },
  chips: { flexDirection: 'row', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, backgroundColor: '#f1f5f9', borderWidth: 1.5, borderColor: '#d1d5db' },
  chipActive: { backgroundColor: '#0f4c81', borderColor: '#0f4c81' },
  chipText: { fontSize: 13, fontWeight: '700', color: '#374151' },
  chipTextActive: { color: '#fff' },
  variantRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  variantRowActive: { backgroundColor: '#eff6ff', borderRadius: 8, paddingHorizontal: 8 },
  variantName: { fontSize: 14, fontWeight: '700', color: '#111827' },
  variantSub: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  cartCard: { marginBottom: 8 },
  cartHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  cartName: { fontSize: 15, fontWeight: '700', color: '#111827' },
  removeBtn: { color: '#dc2626', fontSize: 16, fontWeight: '700', padding: 4 },
  cartInputs: { flexDirection: 'row' },
  subtotal: { textAlign: 'right', fontSize: 13, color: '#0f4c81', fontWeight: '700', marginTop: 4 },
  attachRow: { flexDirection: 'row' },
  attachedText: { fontSize: 13, color: '#16a34a', marginTop: 8, fontWeight: '600' },
  totalCard: { backgroundColor: '#eff6ff', marginBottom: 16 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totalLabel: { fontSize: 16, fontWeight: '700', color: '#374151' },
  totalValue: { fontSize: 22, fontWeight: '800', color: '#0f4c81' },
});
