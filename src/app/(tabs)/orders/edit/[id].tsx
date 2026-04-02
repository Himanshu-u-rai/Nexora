import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Alert,
  TouchableOpacity,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useOrderStore } from '../../../../store/orderStore';
import {
  getOrderById,
  getOrderItems,
  OrderItem,
} from '../../../../services/orderService';
import { getAllShops, Shop } from '../../../../services/shopService';
import {
  getAllVariants,
  ProductVariant,
} from '../../../../services/variantService';
import { getShopVariantPriceMap } from '../../../../services/pricePresetService';
import { formatCurrency } from '../../../../utils/formatCurrency';
import { tomorrowISO, formatDate } from '../../../../utils/formatDate';
import Card from '../../../../components/ui/Card';
import Button from '../../../../components/ui/Button';
import Input from '../../../../components/ui/Input';
import dayjs from 'dayjs';

type CartItem = {
  variant: ProductVariant;
  quantity: string;
  price: string;
};

function buildFallbackVariant(item: OrderItem): ProductVariant {
  return {
    id: item.variantId,
    name: item.variantName ?? `Variant #${item.variantId}`,
    unit: '',
    size: null,
    basePrice: item.price,
  };
}

export default function EditOrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const orderId = Number(id);
  const { editOrder } = useOrderStore();

  const [shops, setShops] = useState<Shop[]>([]);
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [selectedShopId, setSelectedShopId] = useState<number | null>(null);
  const [shopSearch, setShopSearch] = useState('');
  const [shopPriceMap, setShopPriceMap] = useState<Record<number, number>>({});
  const [orderDate, setOrderDate] = useState(tomorrowISO());
  const [cart, setCart] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notEditable, setNotEditable] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (!Number.isInteger(orderId) || orderId <= 0) {
        setNotEditable('Order not found');
        return;
      }

      const [shopList, variantList, order, orderItems] = await Promise.all([
        getAllShops(),
        getAllVariants(),
        getOrderById(orderId),
        getOrderItems(orderId),
      ]);

      if (!order) {
        setNotEditable('Order not found');
        return;
      }

      if (order.status !== 'draft') {
        setNotEditable('Delivered orders cannot be edited');
        return;
      }

      setNotEditable(null);
      setShops(shopList);
      setVariants(variantList);
      setSelectedShopId(order.shopId);
      setOrderDate(order.date);

      const variantById = new Map(variantList.map((variant) => [variant.id, variant]));
      setCart(
        orderItems.map((item) => ({
          variant: variantById.get(item.variantId) ?? buildFallbackVariant(item),
          quantity: String(item.quantity),
          price: String(item.price),
        }))
      );
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not load order for editing');
      setNotEditable('Could not load order');
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    load();
  }, [load]);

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
    if (cart.some((c) => c.variant.id === variant.id)) {
      return;
    }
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

    const hasInvalidPrice = cart.some((c) => getPriceNum(c) < 0);
    if (hasInvalidPrice) {
      Alert.alert('Validation', 'Item price cannot be negative');
      return;
    }

    setSaving(true);
    try {
      await editOrder(orderId, {
        shopId: selectedShopId,
        date: orderDate,
        items: cart.map((c) => ({
          variantId: c.variant.id,
          quantity: getQtyNum(c),
          price: getPriceNum(c),
        })),
      });
      Alert.alert('Updated', 'Order updated successfully', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not update order');
    } finally {
      setSaving(false);
    }
  };

  const selectedShop = shops.find((s) => s.id === selectedShopId);

  if (loading) {
    return (
      <View style={styles.loading}>
        <Text>Loading...</Text>
      </View>
    );
  }

  if (notEditable) {
    return (
      <View style={styles.loading}>
        <Text style={styles.notEditable}>{notEditable}</Text>
        <Button label="Go Back" onPress={() => router.back()} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.sectionTitle}>1. Select Shop</Text>
      <Card>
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
            Preset prices for this retailer auto-fill newly added products.
          </Text>
        ) : null}
      </Card>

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

      <Text style={styles.sectionTitle}>3. Add/Remove Products</Text>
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

      {cart.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>4. Edit Quantities & Prices</Text>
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
            label="Save Changes"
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
  container: { flex: 1, backgroundColor: '#f3f4f6' },
  content: { padding: 16 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  notEditable: { color: '#6b7280', marginBottom: 12 },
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
    backgroundColor: '#f3f4f6',
    borderWidth: 1.5,
    borderColor: '#d1d5db',
  },
  chipActive: { backgroundColor: '#1a56db', borderColor: '#1a56db' },
  chipText: { fontSize: 13, fontWeight: '700', color: '#374151' },
  chipTextActive: { color: '#fff' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dateChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: '#f3f4f6',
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
    borderBottomColor: '#f3f4f6',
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
    color: '#1a56db',
    fontWeight: '700',
    marginTop: 4,
  },
  totalCard: { backgroundColor: '#eff6ff', marginBottom: 16 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totalLabel: { fontSize: 16, fontWeight: '700', color: '#374151' },
  totalValue: { fontSize: 22, fontWeight: '800', color: '#1a56db' },
  shopSelected: { fontSize: 13, color: '#6b7280', marginTop: 6 },
});
