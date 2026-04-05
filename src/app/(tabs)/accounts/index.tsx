import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { getAllShops, Shop } from '../../../services/shopService';
import { getAllSuppliers, Supplier } from '../../../services/supplierService';
import { formatCurrency } from '../../../utils/formatCurrency';
import Card from '../../../components/ui/Card';

export default function AccountsScreen() {
  const router = useRouter();
  const [shops, setShops] = useState<Shop[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const [s, sup] = await Promise.all([getAllShops(), getAllSuppliers()]);
    setShops(s);
    setSuppliers(sup);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const receivableFromShops = shops.reduce(
    (sum, s) => sum + Math.max(0, s.balance),
    0
  );
  const receivableFromSuppliers = suppliers.reduce(
    (sum, s) => sum + Math.max(0, -s.balance),
    0
  );
  const totalReceivable = receivableFromShops + receivableFromSuppliers;

  const payableToSuppliers = suppliers.reduce(
    (sum, s) => sum + Math.max(0, s.balance),
    0
  );
  const payableToShops = shops.reduce(
    (sum, s) => sum + Math.max(0, -s.balance),
    0
  );
  const totalPayable = payableToSuppliers + payableToShops;

  const receivableShopCount = shops.filter((s) => s.balance > 0).length;
  const receivableSupplierCount = suppliers.filter((s) => s.balance < 0).length;
  const payableSupplierCount = suppliers.filter((s) => s.balance > 0).length;
  const payableShopCount = shops.filter((s) => s.balance < 0).length;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      {/* Summary Cards */}
      <View style={styles.summaryRow}>
        <Card style={[styles.summaryCard, styles.receivableCard]}>
          <Text style={styles.summaryLabel}>To Receive</Text>
          <Text style={[styles.summaryValue, { color: '#16a34a' }]}>
            {formatCurrency(totalReceivable)}
          </Text>
          <Text style={styles.summarySubtext}>
            From {receivableShopCount} shops + {receivableSupplierCount} suppliers
          </Text>
        </Card>
        <Card style={[styles.summaryCard, styles.payableCard]}>
          <Text style={styles.summaryLabel}>To Pay</Text>
          <Text style={[styles.summaryValue, { color: '#dc2626' }]}>
            {formatCurrency(totalPayable)}
          </Text>
          <Text style={styles.summarySubtext}>
            To {payableSupplierCount} suppliers + {payableShopCount} shops
          </Text>
        </Card>
      </View>

      {/* Shops Section */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Shop Receivables</Text>
        <TouchableOpacity onPress={() => router.push('/(tabs)/accounts/shops')}>
          <Text style={styles.seeAll}>See All →</Text>
        </TouchableOpacity>
      </View>
      {shops.filter((s) => s.balance > 0).slice(0, 5).map((shop) => (
        <TouchableOpacity
          key={shop.id}
          onPress={() => router.push(`/(tabs)/shops/${shop.id}`)}
          activeOpacity={0.7}
        >
          <Card style={styles.ledgerRow}>
            <Text style={styles.partyName}>{shop.name}</Text>
            <Text style={styles.amountGreen}>{formatCurrency(shop.balance)}</Text>
          </Card>
        </TouchableOpacity>
      ))}
      {shops.filter((s) => s.balance > 0).length === 0 && (
        <Card>
          <Text style={styles.emptyText}>No receivable from shops right now</Text>
        </Card>
      )}

      {/* Suppliers Section */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Supplier Payables</Text>
        <TouchableOpacity
          onPress={() => router.push('/(tabs)/accounts/suppliers')}
        >
          <Text style={styles.seeAll}>See All →</Text>
        </TouchableOpacity>
      </View>
      {suppliers.filter((s) => s.balance > 0).slice(0, 5).map((sup) => (
        <TouchableOpacity
          key={sup.id}
          onPress={() => router.push(`/suppliers/${sup.id}`)}
          activeOpacity={0.7}
        >
          <Card style={styles.ledgerRow}>
            <Text style={styles.partyName}>{sup.name}</Text>
            <Text style={styles.amountRed}>{formatCurrency(sup.balance)}</Text>
          </Card>
        </TouchableOpacity>
      ))}
      {suppliers.filter((s) => s.balance > 0).length === 0 && (
        <Card>
          <Text style={styles.emptyText}>No payable to suppliers right now</Text>
        </Card>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  content: { padding: 16 },
  summaryRow: { flexDirection: 'row', gap: 12, marginBottom: 20 },
  summaryCard: { flex: 1 },
  receivableCard: { borderTopWidth: 4, borderTopColor: '#16a34a' },
  payableCard: { borderTopWidth: 4, borderTopColor: '#dc2626' },
  summaryLabel: { fontSize: 12, color: '#6b7280', fontWeight: '700', marginBottom: 4 },
  summaryValue: { fontSize: 22, fontWeight: '800', marginBottom: 2 },
  summarySubtext: { fontSize: 11, color: '#9ca3af' },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    marginTop: 4,
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#374151' },
  seeAll: { fontSize: 13, color: '#0f4c81', fontWeight: '700' },
  ledgerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  partyName: { fontSize: 15, fontWeight: '600', color: '#111827' },
  amountGreen: { fontSize: 15, fontWeight: '800', color: '#16a34a' },
  amountRed: { fontSize: 15, fontWeight: '800', color: '#dc2626' },
  emptyText: { color: '#6b7280', textAlign: 'center', fontWeight: '600' },
});
