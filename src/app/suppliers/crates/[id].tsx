import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Alert,
  RefreshControl,
} from 'react-native';
import {
  useFocusEffect,
  useLocalSearchParams,
  useNavigation,
  useRouter,
} from 'expo-router';
import { getSupplierById, Supplier } from '../../../services/supplierService';
import {
  createSupplierCrateEntry,
  getSupplierCrateDailySummary,
  getSupplierCrateEntries,
  getSupplierCrateStats,
  SupplierCrateDailySummary,
  SupplierCrateEntry,
  SupplierCrateStats,
} from '../../../services/crateService';
import { formatDate, todayISO } from '../../../utils/formatDate';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import Badge from '../../../components/ui/Badge';
import Input from '../../../components/ui/Input';

export default function SupplierCrateLedgerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const supplierId = Number(id);
  const navigation = useNavigation();
  const router = useRouter();

  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [stats, setStats] = useState<SupplierCrateStats>({
    totalReceived: 0,
    totalReturned: 0,
    outstanding: 0,
  });
  const [daily, setDaily] = useState<SupplierCrateDailySummary[]>([]);
  const [entries, setEntries] = useState<SupplierCrateEntry[]>([]);
  const [date, setDate] = useState(todayISO());
  const [quantity, setQuantity] = useState('');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const sup = await getSupplierById(supplierId);
      setSupplier(sup);
      if (sup) {
        navigation.setOptions({ title: `${sup.name} Crates` });
      }

      const [crateStats, dailyRows, crateEntries] = await Promise.all([
        getSupplierCrateStats(supplierId),
        getSupplierCrateDailySummary(supplierId),
        getSupplierCrateEntries(supplierId),
      ]);

      setStats(crateStats);
      setDaily(dailyRows);
      setEntries(crateEntries);
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not load crate ledger');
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

  const submit = async (movement: 'IN' | 'OUT') => {
    const qty = parseInt(quantity, 10);
    if (isNaN(qty) || qty <= 0) {
      Alert.alert('Validation', 'Enter valid crate quantity');
      return;
    }

    setSaving(true);
    try {
      await createSupplierCrateEntry({
        supplierId,
        date,
        movement,
        quantity: qty,
        note,
      });
      setQuantity('');
      setNote('');
      await load();
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not record crate movement');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.loading}>
        <Text>Loading...</Text>
      </View>
    );
  }

  if (!supplier) {
    return (
      <View style={styles.loading}>
        <Text style={styles.notFound}>Supplier not found</Text>
        <Button label="Go Back" onPress={() => router.back()} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      <Card>
        <Text style={styles.sectionTitle}>Crate Summary</Text>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Received Total</Text>
          <Text style={[styles.summaryValue, { color: '#16a34a' }]}>
            +{stats.totalReceived}
          </Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Returned Total</Text>
          <Text style={[styles.summaryValue, { color: '#dc2626' }]}>
            -{stats.totalReturned}
          </Text>
        </View>
        <View style={[styles.summaryRow, styles.outstandingRow]}>
          <Text style={styles.outstandingLabel}>Crates With You</Text>
          <Badge label={String(stats.outstanding)} color="blue" />
        </View>
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>Record Daily Crate Movement</Text>
        <Input
          label="Date"
          value={date}
          onChangeText={setDate}
          placeholder="YYYY-MM-DD"
        />
        <Input
          label="Quantity"
          value={quantity}
          onChangeText={setQuantity}
          keyboardType="number-pad"
          placeholder="e.g. 100"
        />
        <Input
          label="Note (Optional)"
          value={note}
          onChangeText={setNote}
          placeholder="e.g. Morning dispatch crates"
        />
        <View style={styles.actionRow}>
          <Button
            label="Receive Crates"
            onPress={() => submit('IN')}
            loading={saving}
            style={{ flex: 1, marginRight: 8 }}
          />
          <Button
            label="Return Crates"
            variant="outline"
            onPress={() => submit('OUT')}
            loading={saving}
            style={{ flex: 1 }}
          />
        </View>
      </Card>

      <Text style={styles.listTitle}>Daily Summary</Text>
      {daily.length === 0 ? (
        <Card>
          <Text style={styles.emptyText}>No crate entries yet</Text>
        </Card>
      ) : (
        daily.map((row) => (
          <Card key={row.date} style={styles.rowCard}>
            <View style={styles.rowTop}>
              <Text style={styles.rowDate}>{formatDate(row.date)}</Text>
              <Badge label={`Closing ${row.closing}`} color="gray" />
            </View>
            <View style={styles.rowValues}>
              <Text style={styles.valueText}>Opening: {row.opening}</Text>
              <Text style={[styles.valueText, { color: '#16a34a' }]}>+{row.received}</Text>
              <Text style={[styles.valueText, { color: '#dc2626' }]}>-{row.returned}</Text>
            </View>
          </Card>
        ))
      )}

      <Text style={styles.listTitle}>Recent Entries</Text>
      {entries.length === 0 ? (
        <Card>
          <Text style={styles.emptyText}>No movement entries yet</Text>
        </Card>
      ) : (
        entries.slice(0, 20).map((entry) => (
          <Card key={entry.id} style={styles.rowCard}>
            <View style={styles.rowTop}>
              <Badge
                label={entry.movement === 'IN' ? 'Received' : 'Returned'}
                color={entry.movement === 'IN' ? 'green' : 'red'}
              />
              <Text style={styles.qtyText}>
                {entry.movement === 'IN' ? '+' : '-'}{entry.quantity}
              </Text>
            </View>
            <Text style={styles.entryDate}>{formatDate(entry.date)}</Text>
            {entry.note ? <Text style={styles.entryNote}>{entry.note}</Text> : null}
          </Card>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f3f4f6' },
  content: { padding: 16 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  notFound: { marginBottom: 12, color: '#6b7280' },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#374151',
    marginBottom: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  summaryLabel: { fontSize: 13, color: '#6b7280' },
  summaryValue: { fontSize: 15, fontWeight: '800' },
  outstandingRow: {
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
    marginTop: 10,
    paddingTop: 10,
  },
  outstandingLabel: { fontSize: 14, fontWeight: '700', color: '#111827' },
  actionRow: { flexDirection: 'row', marginTop: 8 },
  listTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#374151',
    marginTop: 6,
    marginBottom: 8,
  },
  rowCard: { marginBottom: 8 },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  rowDate: { fontSize: 14, fontWeight: '700', color: '#111827' },
  rowValues: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  valueText: { fontSize: 13, color: '#374151', fontWeight: '700' },
  qtyText: { fontSize: 16, fontWeight: '800', color: '#111827' },
  entryDate: { fontSize: 12, color: '#6b7280', marginTop: 6 },
  entryNote: { fontSize: 13, color: '#374151', marginTop: 4 },
  emptyText: { color: '#9ca3af', textAlign: 'center' },
});
