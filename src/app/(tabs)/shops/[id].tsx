import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Alert,
  RefreshControl,
  TouchableOpacity,
} from 'react-native';
import {
  useLocalSearchParams,
  useNavigation,
  useRouter,
  useFocusEffect,
} from 'expo-router';
import { getShopById, Shop } from '../../../services/shopService';
import {
  getTransactionsByParty,
  Transaction,
  recordShopPayment,
  recordShopPayout,
} from '../../../services/transactionService';
import { getOrdersByShop, Order } from '../../../services/orderService';
import { formatCurrency } from '../../../utils/formatCurrency';
import { formatDate, todayISO } from '../../../utils/formatDate';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';
import Badge from '../../../components/ui/Badge';

function shopBalanceColor(amount: number): string {
  if (amount > 0) {
    return '#dc2626';
  }
  if (amount < 0) {
    return '#d97706';
  }
  return '#16a34a';
}

function describeShopBalance(amount: number): string {
  if (amount > 0) {
    return `Shop owes you ${formatCurrency(amount)}`;
  }
  if (amount < 0) {
    return `You owe shop ${formatCurrency(Math.abs(amount))}`;
  }
  return 'Clear';
}

function isShopOrderTransaction(note: string | null): boolean {
  return /Order\s*#\d+/i.test(note ?? '');
}

export default function ShopDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const navigation = useNavigation();
  const router = useRouter();
  const shopId = Number(id);

  const [shop, setShop] = useState<Shop | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payNote, setPayNote] = useState('');
  const [paying, setPaying] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const s = await getShopById(shopId);
      setShop(s);
      if (s) {
        navigation.setOptions({ title: s.name });
      }
      const txns = await getTransactionsByParty('SHOP', shopId);
      setTransactions(txns);
      const orderHistory = await getOrdersByShop(shopId);
      setOrders(orderHistory);
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not load shop details');
      setShop(null);
    } finally {
      setLoading(false);
    }
  }, [shopId]);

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

  const handleSettlement = async () => {
    if (!shop) return;
    const amount = parseFloat(payAmount);
    if (isNaN(amount) || amount <= 0) {
      Alert.alert('Invalid', 'Enter a valid payment amount');
      return;
    }
    setPaying(true);
    try {
      if (shop.balance > 0) {
        await recordShopPayment(
          shopId,
          amount,
          payNote || 'Payment received',
          todayISO()
        );
      } else {
        await recordShopPayout(
          shopId,
          amount,
          payNote || 'Payment sent to shop',
          todayISO()
        );
      }
      setPayAmount('');
      setPayNote('');
      await load();
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not record settlement');
    } finally {
      setPaying(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loading}>
        <Text>Loading...</Text>
      </View>
    );
  }

  if (!shop) {
    return (
      <View style={styles.loading}>
        <Text style={{ marginBottom: 12 }}>Shop not found</Text>
        <Button label="Go Back" onPress={() => router.back()} />
      </View>
    );
  }

  const openingBalance = shop.openingBalance ?? 0;
  const closingBalance = shop.balance ?? 0;
  const inAppMovement = closingBalance - openingBalance;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      {/* Shop Info */}
      <Card>
        <Text style={styles.shopName}>{shop.name}</Text>
        {shop.contactName ? (
          <Text style={styles.shopSub}>Retailer: {shop.contactName}</Text>
        ) : null}
        {shop.phone ? <Text style={styles.shopSub}>Phone: {shop.phone}</Text> : null}
        {shop.address ? (
          <Text style={styles.shopSub}>Address: {shop.address}</Text>
        ) : null}
        <View style={styles.balanceRow}>
          <Text style={styles.balanceLabel}>Opening Balance</Text>
          <Text
            style={[styles.balanceDirection, { color: shopBalanceColor(openingBalance) }]}
          >
            {describeShopBalance(openingBalance)}
          </Text>
        </View>
        <View style={styles.balanceRow}>
          <Text style={styles.balanceLabel}>In-App Movement</Text>
          <Text
            style={[
              styles.movementValue,
              {
                color:
                  inAppMovement === 0
                    ? '#16a34a'
                    : inAppMovement > 0
                    ? '#dc2626'
                    : '#1d4ed8',
              },
            ]}
          >
            {`${inAppMovement >= 0 ? '+' : '-'}${formatCurrency(Math.abs(inAppMovement))}`}
          </Text>
        </View>
        <View style={styles.balanceRow}>
          <Text style={styles.balanceLabel}>Closing Balance</Text>
          <Text
            style={[styles.balanceDirection, { color: shopBalanceColor(closingBalance) }]}
          >
            {describeShopBalance(closingBalance)}
          </Text>
        </View>
        <Text style={styles.balanceHint}>Closing = Opening + in-app movement</Text>
      </Card>

      <Button
        label="Set Product Prices"
        variant="outline"
        onPress={() => router.push(`/(tabs)/shops/pricing/${shopId}`)}
        fullWidth
        style={{ marginBottom: 16 }}
      />

      {/* Record Settlement */}
      {shop.balance === 0 ? (
        <Card>
          <Text style={styles.sectionTitle}>Record Settlement</Text>
          <Text style={styles.emptyText}>No pending settlement. This account is clear.</Text>
        </Card>
      ) : (
        <Card>
          <Text style={styles.sectionTitle}>
            {shop.balance > 0 ? 'Collect Payment' : 'Record Payout'}
          </Text>
          <Input
            label="Amount (₹)"
            value={payAmount}
            onChangeText={setPayAmount}
            keyboardType="numeric"
            placeholder={shop.balance > 0 ? 'e.g. 500' : 'e.g. 300'}
          />
          <Input
            label="Note"
            value={payNote}
            onChangeText={setPayNote}
            placeholder={
              shop.balance > 0 ? 'e.g. Cash received' : 'e.g. UPI sent'
            }
          />
          <Button
            label={shop.balance > 0 ? 'Record Collection' : 'Record Payout'}
            onPress={handleSettlement}
            loading={paying}
            fullWidth
          />
        </Card>
      )}

      {/* Delivery Records */}
      <Text style={styles.sectionTitle}>Delivery Records</Text>
      {orders.length === 0 ? (
        <Card>
          <Text style={styles.emptyText}>No orders found for this shop</Text>
        </Card>
      ) : (
        orders.map((order) => (
          <TouchableOpacity
            key={order.id}
            onPress={() => router.push(`/(tabs)/orders/${order.id}`)}
          >
            <Card style={styles.orderCard}>
              <View style={styles.orderRow}>
                <View>
                  <Text style={styles.orderTitle}>Order #{order.id}</Text>
                  <Text style={styles.orderSub}>{formatDate(order.date)}</Text>
                  {order.invoiceFilePath ? (
                    <Text style={styles.orderSub}>Invoice: Available</Text>
                  ) : (
                    <Text style={styles.orderSub}>Invoice: Not generated</Text>
                  )}
                </View>
                <View style={styles.orderRight}>
                  <Badge
                    label={order.status === 'delivered' ? 'Delivered' : 'Pending'}
                    color={order.status === 'delivered' ? 'green' : 'yellow'}
                  />
                  <Text style={styles.orderAmount}>
                    {formatCurrency(order.total ?? 0)}
                  </Text>
                </View>
              </View>
            </Card>
          </TouchableOpacity>
        ))
      )}

      {/* Transaction History */}
      <Text style={styles.sectionTitle}>Transaction History</Text>
      {transactions.length === 0 ? (
        <Card>
          <Text style={styles.emptyText}>No transactions yet</Text>
        </Card>
      ) : (
        transactions.map((txn) => (
          <TouchableOpacity
            key={txn.id}
            onPress={() => router.push(`/transactions/${txn.id}`)}
          >
            <Card style={styles.txnCard}>
              <View style={styles.txnRow}>
                <View>
                  {(() => {
                    const isOrder = isShopOrderTransaction(txn.note);
                    return (
                  <Badge
                    label={isOrder ? 'Order' : 'Payment'}
                    color={isOrder ? 'yellow' : 'green'}
                  />
                    );
                  })()}
                  <Text style={styles.txnNote}>{txn.note}</Text>
                  <Text style={styles.txnDate}>{formatDate(txn.date)}</Text>
                  <Text style={styles.txnOpenHint}>Open details →</Text>
                </View>
                <Text
                  style={[
                    styles.txnAmount,
                    { color: txn.type === 'DEBIT' ? '#dc2626' : '#16a34a' },
                  ]}
                >
                  {txn.type === 'DEBIT' ? '+' : '-'}
                  {formatCurrency(txn.amount)}
                </Text>
              </View>
            </Card>
          </TouchableOpacity>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  content: { padding: 16 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  shopName: { fontSize: 20, fontWeight: '800', color: '#111827', marginBottom: 4 },
  shopSub: { fontSize: 14, color: '#6b7280', marginBottom: 2 },
  balanceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
  },
  balanceLabel: { fontSize: 14, color: '#6b7280', fontWeight: '600' },
  balanceDirection: {
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'right',
    flexShrink: 1,
    marginLeft: 12,
  },
  movementValue: { fontSize: 16, fontWeight: '800' },
  balanceHint: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#374151',
    marginBottom: 10,
    marginTop: 4,
  },
  txnCard: { marginBottom: 8 },
  txnRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  txnNote: { fontSize: 13, color: '#374151', marginTop: 4 },
  txnDate: { fontSize: 12, color: '#9ca3af', marginTop: 2 },
  txnOpenHint: { fontSize: 12, color: '#1d4ed8', marginTop: 4, fontWeight: '600' },
  txnAmount: { fontSize: 16, fontWeight: '800' },
  emptyText: { color: '#9ca3af', textAlign: 'center' },
  orderCard: { marginBottom: 8 },
  orderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  orderTitle: { fontSize: 14, fontWeight: '700', color: '#111827' },
  orderSub: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  orderRight: { alignItems: 'flex-end', gap: 6 },
  orderAmount: { fontSize: 14, fontWeight: '800', color: '#0f4c81' },
});
