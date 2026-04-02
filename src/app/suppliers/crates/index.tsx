import React, { useCallback, useState } from 'react';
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
  getSupplierCrateOutstandingList,
  getTotalOutstandingCrates,
  SupplierCrateOutstanding,
} from '../../../services/crateService';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import EmptyState from '../../../components/ui/EmptyState';

export default function SupplierCratesOverviewScreen() {
  const router = useRouter();
  const [rows, setRows] = useState<SupplierCrateOutstanding[]>([]);
  const [totalOutstanding, setTotalOutstanding] = useState(0);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, total] = await Promise.all([
        getSupplierCrateOutstandingList(),
        getTotalOutstandingCrates(),
      ]);
      setRows(list);
      setTotalOutstanding(total);
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not load crate overview');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const renderItem = ({ item }: { item: SupplierCrateOutstanding }) => (
    <TouchableOpacity onPress={() => router.push(`/suppliers/crates/${item.supplierId}`)}>
      <Card style={styles.rowCard}>
        <View style={styles.rowTop}>
          <Text style={styles.supplierName}>{item.supplierName}</Text>
          <Badge
            label={item.outstanding > 0 ? `With You: ${item.outstanding}` : 'Clear'}
            color={item.outstanding > 0 ? 'blue' : 'green'}
          />
        </View>
        <View style={styles.rowStats}>
          <Text style={[styles.statText, { color: '#16a34a' }]}>Received: {item.totalReceived}</Text>
          <Text style={[styles.statText, { color: '#dc2626' }]}>Returned: {item.totalReturned}</Text>
        </View>
        <Text style={styles.openText}>Open crate ledger →</Text>
      </Card>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={rows}
        keyExtractor={(item) => String(item.supplierId)}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
        ListHeaderComponent={
          <Card style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>Total Crates With You</Text>
            <Text style={styles.summaryValue}>{totalOutstanding}</Text>
          </Card>
        }
        ListEmptyComponent={
          !loading ? (
            <EmptyState
              icon="basket-outline"
              title="No suppliers yet"
              subtitle="Add suppliers to start crate tracking"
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
  summaryCard: { marginBottom: 12, backgroundColor: '#eff6ff' },
  summaryLabel: { fontSize: 13, color: '#1e3a8a', fontWeight: '700' },
  summaryValue: { fontSize: 28, color: '#1d4ed8', fontWeight: '800', marginTop: 4 },
  rowCard: { marginBottom: 8 },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  supplierName: { fontSize: 15, fontWeight: '700', color: '#111827' },
  rowStats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  statText: { fontSize: 13, fontWeight: '700' },
  openText: { fontSize: 12, marginTop: 8, color: '#1d4ed8', fontWeight: '600' },
});
