import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { getAllPurchases, SupplierPurchase } from '../../services/purchaseService';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDate } from '../../utils/formatDate';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import EmptyState from '../../components/ui/EmptyState';

export default function PurchasesHistoryScreen() {
  const router = useRouter();
  const [purchases, setPurchases] = useState<SupplierPurchase[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setPurchases(await getAllPurchases());
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={purchases}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={load} />
        }
        ListHeaderComponent={
          <Button
            label="+ Add Purchase"
            onPress={() => router.push('/purchases/create')}
            fullWidth
            style={{ marginBottom: 12 }}
          />
        }
        renderItem={({ item }) => (
          <TouchableOpacity onPress={() => router.push(`/purchases/${item.id}`)}>
            <Card style={styles.card}>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.supplier}>{item.supplierName}</Text>
                  <Text style={styles.sub}>Purchase #{item.id}</Text>
                  <Text style={styles.sub}>{formatDate(item.date)}</Text>
                  {item.invoiceUri ? <Text style={styles.sub}>Invoice attached</Text> : null}
                </View>
                <Text style={styles.amount}>{formatCurrency(item.totalAmount)}</Text>
              </View>
            </Card>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          !loading ? (
            <EmptyState
              icon="package-variant-closed"
              title="No purchase records"
              subtitle="Use '+ Add Purchase' to create your first purchase record"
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
  card: { marginBottom: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  supplier: { fontSize: 15, fontWeight: '700', color: '#111827' },
  sub: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  amount: { fontSize: 16, fontWeight: '800', color: '#1a56db', marginLeft: 8 },
});
