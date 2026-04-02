import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  Alert,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import {
  getAllInvoices,
  InvoiceRecord,
  shareInvoice,
} from '../../services/invoiceService';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDate, formatDateTime } from '../../utils/formatDate';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import EmptyState from '../../components/ui/EmptyState';

export default function InvoiceRecordsScreen() {
  const router = useRouter();
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setInvoices(await getAllInvoices());
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const handleShare = async (filePath: string) => {
    try {
      await shareInvoice(filePath);
    } catch {
      Alert.alert('Error', 'Could not share invoice');
    }
  };

  return (
    <View style={styles.container}>
      <FlatList
        data={invoices}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={load} />
        }
        renderItem={({ item }) => (
          <Card style={styles.card}>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{item.shopName}</Text>
                <Text style={styles.sub}>Invoice #{item.orderId}</Text>
                <Text style={styles.sub}>Order Date: {formatDate(item.orderDate)}</Text>
                <Text style={styles.sub}>Created: {formatDateTime(item.createdAt)}</Text>
              </View>
              <View style={styles.right}>
                <Badge
                  label={item.orderStatus === 'delivered' ? 'Delivered' : 'Pending'}
                  color={item.orderStatus === 'delivered' ? 'green' : 'yellow'}
                />
                <Text style={styles.amount}>{formatCurrency(item.totalAmount)}</Text>
              </View>
            </View>
            <View style={styles.actionsRow}>
              <Button
                label="Open Order"
                variant="outline"
                onPress={() => router.push(`/(tabs)/orders/${item.orderId}`)}
                style={{ flex: 1, marginRight: 8 }}
              />
              <Button
                label="Share PDF"
                onPress={() => handleShare(item.filePath)}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        )}
        ListEmptyComponent={
          !loading ? (
            <EmptyState
              icon="receipt-text-outline"
              title="No invoices yet"
              subtitle="Generate invoice from any order detail page"
            />
          ) : null
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f3f4f6' },
  list: { padding: 16, paddingBottom: 24 },
  card: { marginBottom: 10 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  right: { alignItems: 'flex-end', gap: 6, marginLeft: 8 },
  title: { fontSize: 15, fontWeight: '700', color: '#111827' },
  sub: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  amount: { fontSize: 15, fontWeight: '800', color: '#1a56db' },
  actionsRow: { flexDirection: 'row', marginTop: 10 },
});
