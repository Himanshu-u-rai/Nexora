import React, { useState, useCallback } from 'react';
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
  useLocalSearchParams,
  useNavigation,
  useRouter,
  useFocusEffect,
} from 'expo-router';
import { getSupplierById, Supplier } from '../../services/supplierService';
import {
  getPurchasesBySupplier,
  SupplierPurchase,
  getSupplierProductHistory,
  SupplierProductHistoryItem,
} from '../../services/purchaseService';
import {
  getTransactionsByParty,
  Transaction,
  recordSupplierCollection,
  recordSupplierPayment,
} from '../../services/transactionService';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDate, todayISO } from '../../utils/formatDate';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Input from '../../components/ui/Input';

function supplierBalanceColor(amount: number): string {
  if (amount > 0) {
    return '#dc2626';
  }
  if (amount < 0) {
    return '#1d4ed8';
  }
  return '#16a34a';
}

function describeSupplierBalance(amount: number): string {
  if (amount > 0) {
    return `You owe supplier ${formatCurrency(amount)}`;
  }
  if (amount < 0) {
    return `Supplier owes you ${formatCurrency(Math.abs(amount))}`;
  }
  return 'Clear';
}

function isPurchaseTransaction(note: string | null): boolean {
  return /Purchase\s*#\d+/i.test(note ?? '');
}

export default function SupplierDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const navigation = useNavigation();
  const router = useRouter();
  const supplierId = Number(id);

  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [purchases, setPurchases] = useState<SupplierPurchase[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [productHistory, setProductHistory] = useState<SupplierProductHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payNote, setPayNote] = useState('');
  const [paying, setPaying] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const sup = await getSupplierById(supplierId);
      setSupplier(sup);
      if (sup) {
        navigation.setOptions({ title: sup.name });
      }
      setPurchases(await getPurchasesBySupplier(supplierId));
      setTransactions(await getTransactionsByParty('SUPPLIER', supplierId));
      setProductHistory(await getSupplierProductHistory(supplierId));
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not load supplier details');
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

  const handleSettlement = async () => {
    if (!supplier) return;
    const amount = parseFloat(payAmount);
    if (isNaN(amount) || amount <= 0) {
      Alert.alert('Invalid', 'Enter a valid payment amount');
      return;
    }
    setPaying(true);
    try {
      if (supplier.balance > 0) {
        await recordSupplierPayment(
          supplierId,
          amount,
          payNote || 'Supplier payment',
          todayISO()
        );
      } else {
        await recordSupplierCollection(
          supplierId,
          amount,
          payNote || 'Payment received from supplier',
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

  const totalPurchased = transactions
    .filter((t) => isPurchaseTransaction(t.note) && t.type === 'CREDIT')
    .reduce((sum, t) => sum + t.amount, 0);
  const totalPaid = transactions
    .filter((t) => !isPurchaseTransaction(t.note) && t.type === 'DEBIT')
    .reduce((sum, t) => sum + t.amount, 0);
  const totalCollected = transactions
    .filter((t) => !isPurchaseTransaction(t.note) && t.type === 'CREDIT')
    .reduce((sum, t) => sum + t.amount, 0);

  if (loading) {
    return <View style={styles.loading}><Text>Loading...</Text></View>;
  }

  if (!supplier) {
    return (
      <View style={styles.loading}>
        <Text style={{ marginBottom: 12 }}>Supplier not found</Text>
        <Button label="Go Back" onPress={() => router.back()} />
      </View>
    );
  }

  const openingBalance = supplier.openingBalance ?? 0;
  const closingBalance = supplier.balance ?? 0;
  const inAppMovement = closingBalance - openingBalance;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      {/* Info */}
      <Card>
        <Text style={styles.name}>{supplier.name}</Text>
        {supplier.phone ? <Text style={styles.sub}>Phone: {supplier.phone}</Text> : null}
        {supplier.address ? <Text style={styles.sub}>Address: {supplier.address}</Text> : null}
        <View style={styles.balanceRow}>
          <Text style={styles.balanceLabel}>Opening Balance</Text>
          <Text style={[styles.balanceDirection, { color: supplierBalanceColor(openingBalance) }]}> 
            {describeSupplierBalance(openingBalance)}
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
          <Text style={[styles.balanceDirection, { color: supplierBalanceColor(closingBalance) }]}> 
            {describeSupplierBalance(closingBalance)}
          </Text>
        </View>
        <Text style={styles.balanceHint}>Closing = Opening + in-app movement</Text>
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>Account Summary</Text>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Total Purchased</Text>
          <Text style={[styles.summaryValue, { color: '#dc2626' }]}>
            {formatCurrency(totalPurchased)}
          </Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Total Paid</Text>
          <Text style={[styles.summaryValue, { color: '#16a34a' }]}>
            {formatCurrency(totalPaid)}
          </Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Total Collected</Text>
          <Text style={[styles.summaryValue, { color: '#1d4ed8' }]}> 
            {formatCurrency(totalCollected)}
          </Text>
        </View>
      </Card>

      {/* Add Purchase */}
      <Button
        label="Add Purchase"
        onPress={() => router.push({ pathname: '/purchases/create', params: { supplierId: id } })}
        fullWidth
        style={{ marginBottom: 16 }}
      />

      <Button
        label="Set Product Prices"
        variant="outline"
        onPress={() => router.push(`/suppliers/pricing/${supplierId}`)}
        fullWidth
        style={{ marginBottom: 16 }}
      />

      <Button
        label="Manage Crates"
        variant="outline"
        onPress={() => router.push(`/suppliers/crates/${supplierId}`)}
        fullWidth
        style={{ marginBottom: 16 }}
      />

      {/* Record Settlement */}
      {supplier.balance === 0 ? (
        <Card>
          <Text style={styles.sectionTitle}>Record Settlement</Text>
          <Text style={styles.emptyText}>No pending settlement. This account is clear.</Text>
        </Card>
      ) : (
        <Card>
          <Text style={styles.sectionTitle}>
            {supplier.balance > 0 ? 'Record Payment' : 'Record Collection'}
          </Text>
          <Input
            label="Amount (₹)"
            value={payAmount}
            onChangeText={setPayAmount}
            keyboardType="numeric"
            placeholder="e.g. 2500"
          />
          <Input
            label="Note"
            value={payNote}
            onChangeText={setPayNote}
            placeholder={
              supplier.balance > 0
                ? 'e.g. Bank transfer'
                : 'e.g. Refund received'
            }
          />
          <Button
            label={supplier.balance > 0 ? 'Record Payment' : 'Record Collection'}
            onPress={handleSettlement}
            loading={paying}
            fullWidth
          />
        </Card>
      )}

      {/* Purchase History */}
      <Text style={styles.sectionTitle}>Purchase History</Text>
      {purchases.length === 0 ? (
        <Card><Text style={styles.emptyText}>No purchases yet</Text></Card>
      ) : (
        purchases.map((p) => (
          <TouchableOpacity
            key={p.id}
            onPress={() => router.push(`/purchases/${p.id}`)}
          >
            <Card style={styles.purchaseCard}>
              <View style={styles.purchaseRow}>
                <View>
                  <Text style={styles.purchaseDate}>{formatDate(p.date)}</Text>
                  <Text style={styles.purchaseSub}>Purchase #{p.id}</Text>
                  {p.invoiceUri ? <Text style={styles.doc}>Invoice attached</Text> : null}
                </View>
                <Text style={styles.purchaseAmt}>{formatCurrency(p.totalAmount)}</Text>
              </View>
            </Card>
          </TouchableOpacity>
        ))
      )}

      {/* Transactions */}
      <Text style={styles.sectionTitle}>Transaction History</Text>
      {transactions.length === 0 ? (
        <Card><Text style={styles.emptyText}>No transactions yet</Text></Card>
      ) : (
        transactions.map((t) => (
          <TouchableOpacity
            key={t.id}
            onPress={() => router.push(`/transactions/${t.id}`)}
          >
            <Card style={styles.txnCard}>
              <View style={styles.txnRow}>
                <View>
                  <Badge
                    label={isPurchaseTransaction(t.note) ? 'Purchase' : 'Payment'}
                    color={isPurchaseTransaction(t.note) ? 'yellow' : 'green'}
                  />
                  <Text style={styles.txnNote}>{t.note || '-'}</Text>
                  <Text style={styles.txnDate}>{formatDate(t.date)}</Text>
                  <Text style={styles.txnOpenHint}>Open details →</Text>
                </View>
                <Text
                  style={[
                    styles.txnAmt,
                    { color: t.type === 'CREDIT' ? '#dc2626' : '#16a34a' },
                  ]}
                >
                  {t.type === 'CREDIT' ? '+' : '-'}
                  {formatCurrency(t.amount)}
                </Text>
              </View>
            </Card>
          </TouchableOpacity>
        ))
      )}

      <Text style={styles.sectionTitle}>Products Bought History</Text>
      {productHistory.length === 0 ? (
        <Card><Text style={styles.emptyText}>No product history yet</Text></Card>
      ) : (
        productHistory.map((item) => (
          <Card key={item.variantId} style={styles.productCard}>
            <View style={styles.productRow}>
              <View>
                <Text style={styles.productName}>{item.variantName}</Text>
                <Text style={styles.productSub}>Total Purchased: {item.totalQty}</Text>
              </View>
              <View style={styles.productRight}>
                <Badge label="Purchased" color="blue" />
                <Text style={styles.productAmt}>{formatCurrency(item.totalAmount)}</Text>
              </View>
            </View>
          </Card>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  content: { padding: 16 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 20, fontWeight: '800', color: '#111827', marginBottom: 4 },
  sub: { fontSize: 13, color: '#6b7280', marginBottom: 2 },
  balanceRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#e5e7eb',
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
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#374151', marginBottom: 10, marginTop: 4 },
  purchaseCard: { marginBottom: 8 },
  purchaseRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  purchaseDate: { fontSize: 14, fontWeight: '700', color: '#111827' },
  purchaseSub: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  purchaseAmt: { fontSize: 16, fontWeight: '800', color: '#0f4c81' },
  doc: { fontSize: 11, color: '#6b7280', marginTop: 2 },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  summaryLabel: { fontSize: 13, color: '#6b7280', fontWeight: '600' },
  summaryValue: { fontSize: 16, fontWeight: '800' },
  txnCard: { marginBottom: 8 },
  txnRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  txnNote: { fontSize: 13, color: '#374151', fontWeight: '600', marginTop: 4 },
  txnDate: { fontSize: 12, color: '#9ca3af', marginTop: 2 },
  txnOpenHint: { fontSize: 12, color: '#1d4ed8', marginTop: 4, fontWeight: '600' },
  txnAmt: { fontSize: 16, fontWeight: '800' },
  productCard: { marginBottom: 8 },
  productRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  productName: { fontSize: 14, fontWeight: '700', color: '#111827' },
  productSub: { fontSize: 12, color: '#6b7280', marginTop: 3 },
  productRight: { alignItems: 'flex-end', gap: 6 },
  productAmt: { fontSize: 14, fontWeight: '800', color: '#0f4c81' },
  emptyText: { color: '#9ca3af', textAlign: 'center' },
});
