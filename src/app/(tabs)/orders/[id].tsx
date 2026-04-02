import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Alert,
  TouchableOpacity,
} from 'react-native';
import {
  useLocalSearchParams,
  useNavigation,
  useRouter,
  useFocusEffect,
} from 'expo-router';
import {
  Order,
  OrderItem,
  getOrderById,
  getOrderItems,
} from '../../../services/orderService';
import { useOrderStore } from '../../../store/orderStore';
import {
  generateInvoice,
  shareInvoice,
  getInvoiceByOrderId,
  Invoice,
} from '../../../services/invoiceService';
import { formatCurrency } from '../../../utils/formatCurrency';
import { formatDate } from '../../../utils/formatDate';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import Badge from '../../../components/ui/Badge';

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const navigation = useNavigation();
  const router = useRouter();
  const { deliverOrder, removeOrder } = useOrderStore();
  const orderId = Number(id);

  const [order, setOrder] = useState<Order | null>(null);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [delivering, setDelivering] = useState(false);
  const [generating, setGenerating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const o = await getOrderById(orderId);
      setOrder(o);
      if (o) {
        navigation.setOptions({ title: `Order #${o.id}` });
      }
      const i = await getOrderItems(orderId);
      setItems(i);
      const inv = await getInvoiceByOrderId(orderId);
      setInvoice(inv);
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not load order');
      setOrder(null);
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const handleDeliver = async () => {
    Alert.alert(
      'Mark as Delivered',
      'This will deduct inventory and update shop balance. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Deliver',
          onPress: async () => {
            setDelivering(true);
            try {
              await deliverOrder(orderId);
              await load();
            } catch (e: any) {
              Alert.alert(
                'Error',
                e?.message || 'Could not mark order as delivered'
              );
            } finally {
              setDelivering(false);
            }
          },
        },
      ]
    );
  };

  const handleGenerateInvoice = async () => {
    setGenerating(true);
    try {
      const inv = await generateInvoice(orderId);
      setInvoice(inv);
      Alert.alert('✅ Invoice Generated', 'PDF saved successfully', [
        {
          text: 'Share',
          onPress: () => shareInvoice(inv.filePath),
        },
        { text: 'OK' },
      ]);
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Could not generate invoice');
    } finally {
      setGenerating(false);
    }
  };

  const handleDelete = () => {
    Alert.alert('Delete Order', 'This will permanently delete the order.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await removeOrder(orderId);
            router.back();
          } catch (e: any) {
            Alert.alert('Error', e?.message || 'Could not delete order');
          }
        },
      },
    ]);
  };

  if (loading) {
    return (
      <View style={styles.loading}>
        <Text>Loading...</Text>
      </View>
    );
  }

  if (!order) {
    return (
      <View style={styles.loading}>
        <Text style={{ marginBottom: 12 }}>Order not found</Text>
        <Button label="Go Back" onPress={() => router.back()} />
      </View>
    );
  }

  const total = items.reduce((s, i) => s + i.quantity * i.price, 0);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      {/* Order Summary */}
      <Card>
        <View style={styles.row}>
          <View>
            <Text style={styles.shopName}>{order.shopName}</Text>
            <Text style={styles.subText}>{formatDate(order.date)}</Text>
          </View>
          <Badge
            label={order.status === 'delivered' ? 'Delivered' : 'Pending'}
            color={order.status === 'delivered' ? 'green' : 'yellow'}
          />
        </View>
      </Card>

      {/* Order Items */}
      <Text style={styles.sectionTitle}>Items</Text>
      <Card>
        {items.map((item) => (
          <View key={item.id} style={styles.itemRow}>
            <View>
              <Text style={styles.itemName}>{item.variantName}</Text>
              <Text style={styles.itemSub}>
                {item.quantity} × {formatCurrency(item.price)}
              </Text>
            </View>
            <Text style={styles.itemTotal}>
              {formatCurrency(item.quantity * item.price)}
            </Text>
          </View>
        ))}
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total</Text>
          <Text style={styles.totalValue}>{formatCurrency(total)}</Text>
        </View>
      </Card>

      {/* Actions */}
      {order.status === 'draft' && (
        <Button
          label="✏️ Edit Order"
          onPress={() => router.push(`/(tabs)/orders/edit/${orderId}`)}
          variant="outline"
          fullWidth
          style={styles.actionBtn}
        />
      )}

      {order.status === 'draft' && (
        <Button
          label="✅ Mark as Delivered"
          onPress={handleDeliver}
          loading={delivering}
          fullWidth
          style={styles.actionBtn}
        />
      )}

      <Button
        label={invoice ? '📄 Regenerate Invoice' : '📄 Generate Invoice'}
        onPress={handleGenerateInvoice}
        loading={generating}
        variant={invoice ? 'secondary' : 'primary'}
        fullWidth
        style={styles.actionBtn}
      />

      {invoice && (
        <Button
          label="📤 Share Invoice"
          onPress={() => shareInvoice(invoice.filePath)}
          variant="outline"
          fullWidth
          style={styles.actionBtn}
        />
      )}

      {order.status === 'draft' && (
        <Button
          label="🗑 Delete Order"
          onPress={handleDelete}
          variant="danger"
          fullWidth
          style={styles.actionBtn}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f3f4f6' },
  content: { padding: 16 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  shopName: { fontSize: 18, fontWeight: '800', color: '#111827', marginBottom: 4 },
  subText: { fontSize: 13, color: '#9ca3af' },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#374151',
    marginVertical: 10,
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  itemName: { fontSize: 14, fontWeight: '700', color: '#111827' },
  itemSub: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  itemTotal: { fontSize: 14, fontWeight: '700', color: '#374151' },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 12,
    marginTop: 4,
  },
  totalLabel: { fontSize: 15, fontWeight: '700', color: '#374151' },
  totalValue: { fontSize: 18, fontWeight: '800', color: '#1a56db' },
  actionBtn: { marginBottom: 12 },
});
