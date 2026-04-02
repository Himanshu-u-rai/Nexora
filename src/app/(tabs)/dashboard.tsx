import React, { useState, useCallback } from 'react';
import type { ComponentProps } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { getTodayOrderStats } from '../../services/orderService';
import { getTotalPendingFromShops } from '../../services/transactionService';
import { getTotalOutstandingCrates } from '../../services/crateService';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDate, todayISO } from '../../utils/formatDate';
import { getProfile } from '../../services/settingsService';
import Card from '../../components/ui/Card';

type Stats = {
  totalOrders: number;
  pendingOrders: number;
  outstandingCrates: number;
  pendingPayments: number;
};

type IconName = ComponentProps<typeof Ionicons>['name'];

function StatCard({
  icon,
  label,
  value,
  color,
  onPress,
}: {
  icon: IconName;
  label: string;
  value: string;
  color: string;
  onPress?: () => void;
}) {
  return (
    <TouchableOpacity
      style={[styles.statCard, { borderLeftColor: color }]}
      onPress={onPress}
      activeOpacity={0.85}
    >
      <View style={styles.statIconWrap}>
        <Ionicons name={icon} size={18} color={color} />
      </View>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

export default function DashboardScreen() {
  const router = useRouter();
  const [stats, setStats] = useState<Stats>({
    totalOrders: 0,
    pendingOrders: 0,
    outstandingCrates: 0,
    pendingPayments: 0,
  });
  const [refreshing, setRefreshing] = useState(false);
  const [ownerName, setOwnerName] = useState('');

  const loadStats = useCallback(async () => {
    try {
      let totalOrders = 0;
      let pendingOrders = 0;
      let outstandingCrates = 0;
      let pendingPayments = 0;

      try {
        const orderStats = await getTodayOrderStats();
        totalOrders = orderStats?.total ?? 0;
        pendingOrders = orderStats?.pending ?? 0;
      } catch (e) {
        console.error('Dashboard: order stats error:', e);
      }

      try {
        outstandingCrates = await getTotalOutstandingCrates();
      } catch (e) {
        console.error('Dashboard: crate stats error:', e);
      }

      try {
        const pending = await getTotalPendingFromShops();
        pendingPayments = pending ?? 0;
      } catch (e) {
        console.error('Dashboard: pending payments error:', e);
      }

      setStats({ totalOrders, pendingOrders, outstandingCrates, pendingPayments });

      try {
        const p = await getProfile();
        setOwnerName(p.ownerName || p.businessName || '');
      } catch {}
    } catch (e) {
      console.error('Dashboard load error:', e);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadStats();
    }, [loadStats])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadStats();
    setRefreshing(false);
  }, [loadStats]);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.greeting}>
          {ownerName ? `Welcome, ${ownerName}` : 'Welcome'}
        </Text>
        <Text style={styles.date}>{formatDate(todayISO())}</Text>
      </View>

      {/* Stats Grid */}
      <Text style={styles.sectionTitle}>Today's Summary</Text>
      <View style={styles.statsGrid}>
        <StatCard
          icon="receipt-outline"
          label="Total Orders"
          value={String(stats.totalOrders)}
          color="#0f4c81"
          onPress={() => router.push('/(tabs)/orders')}
        />
        <StatCard
          icon="time-outline"
          label="Pending Deliveries"
          value={String(stats.pendingOrders)}
          color="#9a6700"
          onPress={() => router.push('/(tabs)/orders')}
        />
        <StatCard
          icon="cube-outline"
          label="Crates With You"
          value={String(stats.outstandingCrates)}
          color={stats.outstandingCrates > 0 ? '#0f4c81' : '#166534'}
          onPress={() => router.push('/suppliers/crates')}
        />
        <StatCard
          icon="wallet-outline"
          label="Pending Payments"
          value={formatCurrency(stats.pendingPayments)}
          color="#166534"
          onPress={() => router.push('/(tabs)/accounts')}
        />
      </View>

      {/* Quick Actions */}
      <Text style={styles.sectionTitle}>Quick Actions</Text>
      <View style={styles.actionsGrid}>
        {[
          { icon: 'add-circle-outline' as IconName, label: 'New Order', route: '/(tabs)/orders/create' },
          { icon: 'storefront-outline' as IconName, label: 'Shops', route: '/(tabs)/shops' },
          { icon: 'archive-outline' as IconName, label: 'Inventory', route: '/(tabs)/inventory' },
          { icon: 'albums-outline' as IconName, label: 'Manage Crates', route: '/suppliers/crates' },
          { icon: 'wallet-outline' as IconName, label: 'Accounts', route: '/(tabs)/accounts' },
          { icon: 'cart-outline' as IconName, label: 'Purchases', route: '/purchases' },
          { icon: 'document-text-outline' as IconName, label: 'Invoices', route: '/invoices' },
          { icon: 'flask-outline' as IconName, label: 'Products', route: '/variants' },
          { icon: 'car-outline' as IconName, label: 'Suppliers', route: '/suppliers' },
        ].map((action) => (
          <TouchableOpacity
            key={action.label}
            style={styles.actionBtn}
            onPress={() => router.push(action.route as any)}
            activeOpacity={0.8}
          >
            <View style={styles.actionIconWrap}>
              <Ionicons name={action.icon} size={20} color="#0f4c81" />
            </View>
            <Text style={styles.actionLabel}>{action.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Tip */}
      <Card style={styles.tipCard}>
        <Text style={styles.tipTitle}>Planning Tip</Text>
        <Text style={styles.tipText}>
          Pull down to refresh the dashboard. Create tomorrow's orders today to
          plan your deliveries.
        </Text>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  content: { padding: 16 },
  header: {
    backgroundColor: '#0f4c81',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
  },
  greeting: { fontSize: 21, fontWeight: '800', color: '#fff', marginBottom: 4 },
  date: { fontSize: 14, color: '#d7e8f5' },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 12,
    marginTop: 4,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },
  statCard: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 16,
    width: '47%',
    borderLeftWidth: 3,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  statIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 10,
  },
  statValue: { fontSize: 22, fontWeight: '800', marginBottom: 2 },
  statLabel: { fontSize: 12, color: '#64748b', fontWeight: '600' },
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },
  actionBtn: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 14,
    width: '31%',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  actionIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#dbe3ec',
    marginBottom: 8,
  },
  actionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
    textAlign: 'center',
  },
  tipCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  tipTitle: { fontWeight: '800', color: '#0f4c81', marginBottom: 6 },
  tipText: { fontSize: 13, color: '#475569', lineHeight: 18 },
});
