import React, { useState, useCallback, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  RefreshControl,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useOrderStore } from '../../../store/orderStore';
import { Order } from '../../../services/orderService';
import { getAggregatedOrderItems } from '../../../services/orderService';
import { formatCurrency } from '../../../utils/formatCurrency';
import { formatDate, todayISO, tomorrowISO } from '../../../utils/formatDate';
import Card from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import EmptyState from '../../../components/ui/EmptyState';
import dayjs from 'dayjs';

type AggregatedItem = { variantName: string; unit: string; totalQty: number };

export default function OrdersScreen() {
  const router = useRouter();
  const { orders, selectedDate, loading, fetchOrdersByDate, setSelectedDate } =
    useOrderStore();
  const [aggregated, setAggregated] = useState<AggregatedItem[]>([]);
  const [showAgg, setShowAgg] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'pending' | 'delivered' | 'all'>(
    selectedDate === todayISO() ? 'pending' : 'all'
  );

  useEffect(() => {
    setStatusFilter(selectedDate === todayISO() ? 'pending' : 'all');
  }, [selectedDate]);

  useFocusEffect(
    useCallback(() => {
      fetchOrdersByDate(selectedDate);
    }, [selectedDate, fetchOrdersByDate])
  );

  const loadAggregated = async () => {
    const items = await getAggregatedOrderItems(selectedDate);
    setAggregated(items);
    setShowAgg(true);
  };

  const dates = [
    { label: 'Yesterday', value: dayjs().subtract(1, 'day').format('YYYY-MM-DD') },
    { label: 'Today', value: todayISO() },
    { label: 'Tomorrow', value: tomorrowISO() },
  ];

  const visibleOrders = useMemo(() => {
    if (statusFilter === 'all') return orders;
    if (statusFilter === 'pending') {
      return orders.filter((order) => order.status === 'draft');
    }
    return orders.filter((order) => order.status === 'delivered');
  }, [orders, statusFilter]);

  const renderOrder = ({ item }: { item: Order }) => (
    <TouchableOpacity onPress={() => router.push(`/(tabs)/orders/${item.id}`)}>
      <Card>
        <View style={styles.orderRow}>
          <View>
            <Text style={styles.shopName}>{item.shopName}</Text>
            <Text style={styles.orderDate}>{formatDate(item.date)}</Text>
          </View>
          <View style={styles.orderRight}>
            <Badge
              label={item.status === 'delivered' ? 'Delivered' : 'Pending'}
              color={item.status === 'delivered' ? 'green' : 'yellow'}
            />
            <Text style={styles.orderTotal}>
              {item.total != null ? formatCurrency(item.total) : '—'}
            </Text>
          </View>
        </View>
      </Card>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      {/* Date Selector */}
      <View style={styles.dateTabs}>
        {dates.map((d) => (
          <TouchableOpacity
            key={d.value}
            style={[
              styles.dateTab,
              selectedDate === d.value && styles.dateTabActive,
            ]}
            onPress={() => {
              setSelectedDate(d.value);
              setShowAgg(false);
            }}
          >
            <Text
              style={[
                styles.dateTabText,
                selectedDate === d.value && styles.dateTabTextActive,
              ]}
            >
              {d.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Aggregation Section */}
      {showAgg && aggregated.length > 0 && (
        <Card style={styles.aggCard}>
          <Text style={styles.aggTitle}>
            Total Stock Needed - {formatDate(selectedDate)}
          </Text>
          {aggregated.map((item) => (
            <View key={item.variantName} style={styles.aggRow}>
              <Text style={styles.aggName}>{item.variantName}</Text>
              <Text style={styles.aggQty}>
                {item.totalQty} {item.unit}
              </Text>
            </View>
          ))}
        </Card>
      )}

      <View style={styles.filterRow}>
        {[
          { label: 'Pending', value: 'pending' as const },
          { label: 'Delivered', value: 'delivered' as const },
          { label: 'All', value: 'all' as const },
        ].map((filter) => (
          <TouchableOpacity
            key={filter.value}
            style={[
              styles.filterChip,
              statusFilter === filter.value && styles.filterChipActive,
            ]}
            onPress={() => setStatusFilter(filter.value)}
          >
            <Text
              style={[
                styles.filterChipText,
                statusFilter === filter.value && styles.filterChipTextActive,
              ]}
            >
              {filter.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <FlatList
        data={visibleOrders}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderOrder}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={() => fetchOrdersByDate(selectedDate)}
          />
        }
        ListHeaderComponent={
          <View style={styles.listHeader}>
            <Text style={styles.listTitle}>
              {visibleOrders.length} order{visibleOrders.length !== 1 ? 's' : ''} on{' '}
              {formatDate(selectedDate)}
            </Text>
            <TouchableOpacity onPress={loadAggregated}>
              <Text style={styles.aggBtn}>Aggregate</Text>
            </TouchableOpacity>
          </View>
        }
        ListEmptyComponent={
          !loading ? (
            <EmptyState
              icon="clipboard-text-outline"
              title="No orders in this filter"
              subtitle="Try changing filter or tap '+' to create an order"
            />
          ) : null
        }
      />

      <TouchableOpacity
        style={styles.fab}
        onPress={() => router.push('/(tabs)/orders/create')}
      >
        <Text style={styles.fabText}>+</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  dateTabs: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
    gap: 8,
  },
  dateTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
  },
  dateTabActive: { backgroundColor: '#0f4c81' },
  dateTabText: { fontSize: 13, fontWeight: '700', color: '#6b7280' },
  dateTabTextActive: { color: '#fff' },
  list: { padding: 16, paddingBottom: 90 },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  listTitle: { fontSize: 14, fontWeight: '700', color: '#374151' },
  aggBtn: { color: '#0f4c81', fontSize: 13, fontWeight: '700' },
  orderRow: { flexDirection: 'row', justifyContent: 'space-between' },
  shopName: { fontSize: 16, fontWeight: '700', color: '#111827', marginBottom: 4 },
  orderDate: { fontSize: 12, color: '#9ca3af' },
  orderRight: { alignItems: 'flex-end', gap: 6 },
  orderTotal: { fontSize: 15, fontWeight: '700', color: '#111827' },
  aggCard: { marginHorizontal: 16, marginTop: 8 },
  aggTitle: { fontSize: 14, fontWeight: '700', color: '#374151', marginBottom: 10 },
  aggRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  aggName: { fontSize: 14, color: '#374151' },
  aggQty: { fontSize: 14, fontWeight: '700', color: '#0f4c81' },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    marginTop: 8,
    marginBottom: 2,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#d1d5db',
    backgroundColor: '#fff',
  },
  filterChipActive: {
    backgroundColor: '#0f4c81',
    borderColor: '#0f4c81',
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#374151',
  },
  filterChipTextActive: {
    color: '#fff',
  },
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 20,
    backgroundColor: '#0f4c81',
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0f4c81',
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 8,
  },
  fabText: { color: '#fff', fontSize: 30, lineHeight: 34 },
});
