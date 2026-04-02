import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
} from 'react-native';
import {
  useLocalSearchParams,
  useRouter,
  useNavigation,
  useFocusEffect,
} from 'expo-router';
import {
  getTransactionById,
  Transaction,
} from '../../services/transactionService';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDate } from '../../utils/formatDate';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';

type ParsedReference = {
  kind: 'order' | 'purchase';
  id: number;
};

function parseReference(note: string | null): ParsedReference | null {
  if (!note) {
    return null;
  }

  const orderMatch = note.match(/Order\s*#(\d+)/i);
  if (orderMatch) {
    return { kind: 'order', id: Number(orderMatch[1]) };
  }

  const purchaseMatch = note.match(/Purchase\s*#(\d+)/i);
  if (purchaseMatch) {
    return { kind: 'purchase', id: Number(purchaseMatch[1]) };
  }

  return null;
}

function isOrderTransaction(note: string | null): boolean {
  return /Order\s*#\d+/i.test(note ?? '');
}

function isPurchaseTransaction(note: string | null): boolean {
  return /Purchase\s*#\d+/i.test(note ?? '');
}

function isShopPayout(note: string | null): boolean {
  return /Payment\s+sent\s+to\s+shop/i.test(note ?? '');
}

function isSupplierCollection(note: string | null): boolean {
  return /Payment\s+received\s+from\s+supplier/i.test(note ?? '');
}

function getNatureLabel(txn: Transaction): string {
  if (txn.partyType === 'SHOP') {
    if (isOrderTransaction(txn.note)) {
      return 'Order delivered (receivable increased)';
    }
    if (isShopPayout(txn.note)) {
      return 'Payment sent to shop (payable reduced)';
    }
    return txn.type === 'CREDIT'
      ? 'Payment received from retailer'
      : 'Shop account settlement';
  }
  if (txn.partyType === 'SUPPLIER') {
    if (isPurchaseTransaction(txn.note)) {
      return 'Purchase booked (payable increased)';
    }
    if (isSupplierCollection(txn.note)) {
      return 'Payment received from supplier (receivable reduced)';
    }
    return txn.type === 'DEBIT'
      ? 'Payment sent to supplier'
      : 'Supplier account settlement';
  }
  return txn.type === 'CREDIT' ? 'Credit entry' : 'Debit entry';
}

function getBadge(txn: Transaction): { label: string; color: 'green' | 'yellow' } {
  if (txn.partyType === 'SHOP') {
    return isOrderTransaction(txn.note)
      ? { label: 'Order', color: 'yellow' }
      : { label: 'Payment', color: 'green' };
  }
  if (txn.partyType === 'SUPPLIER') {
    return isPurchaseTransaction(txn.note)
      ? { label: 'Purchase', color: 'yellow' }
      : { label: 'Payment', color: 'green' };
  }
  return txn.type === 'CREDIT'
    ? { label: 'Credit', color: 'green' }
    : { label: 'Debit', color: 'yellow' };
}

export default function TransactionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const txId = Number(id);
  const router = useRouter();
  const navigation = useNavigation();

  const [transaction, setTransaction] = useState<Transaction | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (!Number.isInteger(txId) || txId <= 0) {
        setTransaction(null);
        return;
      }
      const tx = await getTransactionById(txId);
      setTransaction(tx);
      if (tx) {
        navigation.setOptions({ title: `Transaction #${tx.id}` });
      }
    } finally {
      setLoading(false);
    }
  }, [txId]);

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

  if (loading) {
    return (
      <View style={styles.loading}>
        <Text>Loading...</Text>
      </View>
    );
  }

  if (!transaction) {
    return (
      <View style={styles.loading}>
        <Text style={styles.notFound}>Transaction not found</Text>
        <Button label="Go Back" onPress={() => router.back()} />
      </View>
    );
  }

  const badge = getBadge(transaction);
  const reference = parseReference(transaction.note);
  const isPositive =
    (transaction.partyType === 'SHOP' && transaction.type === 'DEBIT') ||
    (transaction.partyType === 'SUPPLIER' && transaction.type === 'CREDIT') ||
    (transaction.partyType === 'BANK' && transaction.type === 'CREDIT');

  const openReference = () => {
    if (!reference) {
      return;
    }
    if (reference.kind === 'order') {
      router.push(`/(tabs)/orders/${reference.id}`);
      return;
    }
    router.push(`/purchases/${reference.id}`);
  };

  const openParty = () => {
    if (!transaction.partyId) {
      return;
    }
    if (transaction.partyType === 'SHOP') {
      router.push(`/(tabs)/shops/${transaction.partyId}`);
      return;
    }
    if (transaction.partyType === 'SUPPLIER') {
      router.push(`/suppliers/${transaction.partyId}`);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      <Card>
        <View style={styles.rowTop}>
          <Text style={styles.txnId}>Transaction #{transaction.id}</Text>
          <Badge label={badge.label} color={badge.color} />
        </View>
        <Text style={styles.nature}>{getNatureLabel(transaction)}</Text>

        <View style={styles.kvRow}>
          <Text style={styles.key}>Party</Text>
          <Text style={styles.value}>
            {transaction.partyName || `${transaction.partyType} #${transaction.partyId ?? '-'}`}
          </Text>
        </View>
        <View style={styles.kvRow}>
          <Text style={styles.key}>Date</Text>
          <Text style={styles.value}>{formatDate(transaction.date)}</Text>
        </View>
        <View style={styles.kvRow}>
          <Text style={styles.key}>Amount</Text>
          <Text
            style={[
              styles.amount,
              { color: isPositive ? '#dc2626' : '#16a34a' },
            ]}
          >
            {isPositive ? '+' : '-'}
            {formatCurrency(transaction.amount)}
          </Text>
        </View>
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>Note</Text>
        <Text style={styles.note}>{transaction.note || 'No note added'}</Text>
      </Card>

      {reference ? (
        <Card>
          <Text style={styles.sectionTitle}>Related Record</Text>
          <Button
            label={
              reference.kind === 'order'
                ? `Open Order #${reference.id}`
                : `Open Purchase #${reference.id}`
            }
            onPress={openReference}
            fullWidth
          />
        </Card>
      ) : null}

      {transaction.partyId && transaction.partyType !== 'BANK' ? (
        <Card>
          <Text style={styles.sectionTitle}>Related Account</Text>
          <Button
            label={
              transaction.partyType === 'SHOP'
                ? 'Open Shop Account'
                : 'Open Supplier Account'
            }
            variant="outline"
            onPress={openParty}
            fullWidth
          />
        </Card>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f3f4f6' },
  content: { padding: 16 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  notFound: { marginBottom: 12, color: '#6b7280' },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  txnId: { fontSize: 18, fontWeight: '800', color: '#111827' },
  nature: { fontSize: 13, color: '#6b7280', marginBottom: 12 },
  kvRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  key: { fontSize: 13, color: '#6b7280' },
  value: { fontSize: 14, color: '#111827', fontWeight: '600', maxWidth: '70%', textAlign: 'right' },
  amount: { fontSize: 18, fontWeight: '800' },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#374151', marginBottom: 6 },
  note: { fontSize: 14, color: '#111827' },
});
