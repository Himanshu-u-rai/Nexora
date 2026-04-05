import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Alert,
  TouchableOpacity,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useShopStore } from '../../../store/shopStore';
import { useVariantStore } from '../../../store/variantStore';
import { useOrderStore } from '../../../store/orderStore';
import { ProductVariant } from '../../../services/variantService';
import { getShopVariantPriceMap } from '../../../services/pricePresetService';
import { formatCurrency } from '../../../utils/formatCurrency';
import { tomorrowISO, formatDate } from '../../../utils/formatDate';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import dayjs from 'dayjs';

type CartItem = {
  variant: ProductVariant;
  quantity: string;
  price: string;
};

export default function CreateOrderScreen() {
  const router = useRouter();
  const { shops, fetchShops } = useShopStore();
  const { variants, fetchVariants } = useVariantStore();
  const { addOrder, selectedDate, setSelectedDate } = useOrderStore();

  const [selectedShopId, setSelectedShopId] = useState<number | null>(null);
  const [shopSearch, setShopSearch] = useState('');
  const [shopPriceMap, setShopPriceMap] = useState<Record<number, number>>({});
  const [orderDate, setOrderDate] = useState(tomorrowISO());
  const [cart, setCart] = useState<CartItem[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchShops();
    fetchVariants();
  }, []);

  useEffect(() => {
    let mounted = true;

    const loadPresetPrices = async () => {
      if (!selectedShopId) {
        if (mounted) {
          setShopPriceMap({});
        }
        return;
      }

      try {
        const priceMap = await getShopVariantPriceMap(selectedShopId);
        if (!mounted) {
          return;
        }

        setShopPriceMap(priceMap);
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
          setShopPriceMap({});
        }
      }
    };

    loadPresetPrices();
    return () => {
      mounted = false;
    };
  }, [selectedShopId]);

  const addToCart = (variant: ProductVariant) => {
    const exists = cart.find((c) => c.variant.id === variant.id);
    if (exists) return;
    const presetPrice = shopPriceMap[variant.id];
    setCart([
      ...cart,
      {
        variant,
        quantity: '1',
        price: String(presetPrice ?? variant.basePrice),
      },
    ]);
  };

  const removeFromCart = (variantId: number) => {
    setCart(cart.filter((c) => c.variant.id !== variantId));
  };

  const updateQty = (variantId: number, qty: string) => {
    setCart(
      cart.map((c) =>
        c.variant.id === variantId ? { ...c, quantity: qty } : c
      )
    );
  };

  const updatePrice = (variantId: number, price: string) => {
    setCart(
      cart.map((c) =>
        c.variant.id === variantId ? { ...c, price } : c
      )
    );
  };

  const getQtyNum = (item: CartItem) => {
    const n = parseInt(item.quantity);
    return isNaN(n) ? 0 : n;
  };
  const getPriceNum = (item: CartItem) => {
    const p = parseFloat(item.price);
    return isNaN(p) ? 0 : p;
  };

  const total = cart.reduce((sum, c) => sum + getQtyNum(c) * getPriceNum(c), 0);

  const handleSave = async () => {
    if (!selectedShopId) {
      Alert.alert('Validation', 'Please select a shop');
      return;
    }
    if (cart.length === 0) {
      Alert.alert('Validation', 'Add at least one product');
      return;
    }
    const hasZeroQty = cart.some((c) => getQtyNum(c) <= 0);
    if (hasZeroQty) {
      Alert.alert('Validation', 'All quantities must be greater than 0');
      return;
    }

    setSaving(true);
    try {
      await addOrder({
        shopId: selectedShopId,
        date: orderDate,
        items: cart.map((c) => ({
          variantId: c.variant.id,
          quantity: getQtyNum(c),
          price: getPriceNum(c),
        })),
      });
      if (orderDate !== selectedDate) {
        setSelectedDate(orderDate);
      }
      router.back();
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not save order');
    } finally {
      setSaving(false);
    }
  };

  const selectedShop = shops.find((s) => s.id === selectedShopId);
  const filteredShops = useMemo(() => {
    const query = shopSearch.trim().toLowerCase();
    if (!query) {
      return shops;
    }

    return shops.filter((shop) => {
      const searchable = `${shop.name} ${shop.contactName ?? ''} ${shop.phone ?? ''}`.toLowerCase();
      return searchable.includes(query);
    });
  }, [shops, shopSearch]);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {/* Step 1: Select Shop */}
      <Text style={styles.sectionTitle}>1. Select Shop</Text>
      <Card>
        {shops.length === 0 ? (
          <Text style={styles.emptyText}>No shops. Add shops first.</Text>
        ) : (
          <>
            <Input
              label="Search Shop / Retailer"
              value={shopSearch}
              onChangeText={setShopSearch}
              placeholder="Type shop name, retailer name, or phone"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
            />

            {filteredShops.length === 0 ? (
              <Text style={styles.noShopMatch}>
                No shops match "{shopSearch.trim()}"
              </Text>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={styles.shopChips}>
                  {filteredShops.map((shop) => (
                    <TouchableOpacity
                      key={shop.id}
                      style={[
                        styles.chip,
                        selectedShopId === shop.id && styles.chipActive,
                      ]}
                      onPress={() => setSelectedShopId(shop.id)}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          selectedShopId === shop.id && styles.chipTextActive,
                        ]}
                      >
                        {shop.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>
            )}

            {selectedShopId ? (
              <Text style={styles.presetHint}>
                Preset prices for this retailer auto-fill product prices.
              </Text>
            ) : null}
          </>
        )}
      </Card>

      {/* Step 2: Date */}
      <Text style={styles.sectionTitle}>2. Delivery Date</Text>
      <Card>
        <View style={styles.dateRow}>
          {[
            { label: 'Today', value: dayjs().format('YYYY-MM-DD') },
            { label: 'Tomorrow', value: tomorrowISO() },
          ].map((d) => (
            <TouchableOpacity
              key={d.value}
              style={[
                styles.dateChip,
                orderDate === d.value && styles.chipActive,
              ]}
              onPress={() => setOrderDate(d.value)}
            >
              <Text
                style={[
                  styles.chipText,
                  orderDate === d.value && styles.chipTextActive,
                ]}
              >
                {d.label}
              </Text>
            </TouchableOpacity>
          ))}
          <Text style={styles.dateLabel}>{formatDate(orderDate)}</Text>
        </View>
      </Card>

      {/* Step 3: Add Products */}
      <Text style={styles.sectionTitle}>3. Add Products</Text>
      <Card>
        {variants.length === 0 ? (
          <Text style={styles.emptyText}>
            No products. Add variants first from the menu.
          </Text>
        ) : (
          variants.map((v) => {
            const inCart = cart.some((c) => c.variant.id === v.id);
            return (
              <TouchableOpacity
                key={v.id}
                style={[styles.variantRow, inCart && styles.variantRowActive]}
                onPress={() => (inCart ? removeFromCart(v.id) : addToCart(v))}
              >
                <View>
                  <Text style={styles.variantName}>{v.name}</Text>
                  <Text style={styles.variantSub}>
                    {v.unit} · {formatCurrency(v.basePrice)}
                  </Text>
                </View>
                <Text style={styles.variantCheck}>{inCart ? 'Added' : 'Add'}</Text>
              </TouchableOpacity>
            );
          })
        )}
      </Card>

      {/* Cart */}
      {cart.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>4. Cart</Text>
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
                  <Input
                    label="Qty"
                    value={item.quantity}
                    onChangeText={(v) => updateQty(item.variant.id, v)}
                    keyboardType="number-pad"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Input
                    label="Price (₹)"
                    value={item.price}
                    onChangeText={(v) => updatePrice(item.variant.id, v)}
                    keyboardType="decimal-pad"
                  />
                </View>
              </View>
              <Text style={styles.cartSubtotal}>
                Subtotal: {formatCurrency(getQtyNum(item) * getPriceNum(item))}
              </Text>
            </Card>
          ))}

          {/* Total */}
          <Card style={styles.totalCard}>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Order Total</Text>
              <Text style={styles.totalValue}>{formatCurrency(total)}</Text>
            </View>
            {selectedShop && (
              <Text style={styles.shopSelected}>Shop: {selectedShop.name}</Text>
            )}
          </Card>

          <Button
            label="Save Order"
            onPress={handleSave}
            loading={saving}
            fullWidth
            style={{ marginBottom: 30 }}
          />
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  content: { padding: 16 },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#374151',
    marginBottom: 10,
    marginTop: 8,
  },
  emptyText: { color: '#9ca3af', fontSize: 14, textAlign: 'center' },
  noShopMatch: { color: '#6b7280', fontSize: 13, fontWeight: '600' },
  presetHint: { color: '#1d4ed8', fontSize: 12, marginTop: 8, fontWeight: '600' },
  shopChips: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: '#f1f5f9',
    borderWidth: 1.5,
    borderColor: '#d1d5db',
  },
  chipActive: { backgroundColor: '#0f4c81', borderColor: '#0f4c81' },
  chipText: { fontSize: 13, fontWeight: '700', color: '#374151' },
  chipTextActive: { color: '#fff' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dateChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: '#f1f5f9',
    borderWidth: 1.5,
    borderColor: '#d1d5db',
  },
  dateLabel: { fontSize: 13, color: '#6b7280', marginLeft: 8 },
  variantRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  variantRowActive: { backgroundColor: '#eff6ff', borderRadius: 8, paddingHorizontal: 8 },
  variantName: { fontSize: 14, fontWeight: '700', color: '#111827' },
  variantSub: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  variantCheck: { fontSize: 12, fontWeight: '700', color: '#0f4c81' },
  cartCard: { marginBottom: 8 },
  cartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  cartName: { fontSize: 15, fontWeight: '700', color: '#111827' },
  removeBtn: { color: '#dc2626', fontSize: 16, fontWeight: '700', padding: 4 },
  cartInputs: { flexDirection: 'row' },
  cartSubtotal: {
    textAlign: 'right',
    fontSize: 13,
    color: '#0f4c81',
    fontWeight: '700',
    marginTop: 4,
  },
  totalCard: { backgroundColor: '#eff6ff', marginBottom: 16 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totalLabel: { fontSize: 16, fontWeight: '700', color: '#374151' },
  totalValue: { fontSize: 22, fontWeight: '800', color: '#0f4c81' },
  shopSelected: { fontSize: 13, color: '#6b7280', marginTop: 6 },
});
