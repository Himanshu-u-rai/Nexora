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

function StatCard({
  emoji,
  label,
  value,
  color,
  onPress,
}: {
  emoji: string;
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
      <Text style={styles.statEmoji}>{emoji}</Text>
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
        <Text style={styles.greeting}>🥛 {ownerName ? `Hi, ${ownerName}!` : 'Good morning!'}</Text>
        <Text style={styles.date}>{formatDate(todayISO())}</Text>
      </View>

      {/* Stats Grid */}
      <Text style={styles.sectionTitle}>Today's Summary</Text>
      <View style={styles.statsGrid}>
        <StatCard
          emoji="📋"
          label="Total Orders"
          value={String(stats.totalOrders)}
          color="#1a56db"
          onPress={() => router.push('/(tabs)/orders')}
        />
        <StatCard
          emoji="🕐"
          label="Pending Deliveries"
          value={String(stats.pendingOrders)}
          color="#d97706"
          onPress={() => router.push('/(tabs)/orders')}
        />
        <StatCard
          emoji="🧺"
          label="Crates With You"
          value={String(stats.outstandingCrates)}
          color={stats.outstandingCrates > 0 ? '#1d4ed8' : '#16a34a'}
          onPress={() => router.push('/suppliers/crates')}
        />
        <StatCard
          emoji="💰"
          label="Pending Payments"
          value={formatCurrency(stats.pendingPayments)}
          color="#7c3aed"
          onPress={() => router.push('/(tabs)/accounts')}
        />
      </View>

      {/* Quick Actions */}
      <Text style={styles.sectionTitle}>Quick Actions</Text>
      <View style={styles.actionsGrid}>
        {[
          { emoji: '➕', label: 'New Order', route: '/(tabs)/orders/create' },
          { emoji: '🏪', label: 'Shops', route: '/(tabs)/shops' },
          { emoji: '📦', label: 'Inventory', route: '/(tabs)/inventory' },
          { emoji: '🧺', label: 'Manage Crates', route: '/suppliers/crates' },
          { emoji: '🧾', label: 'Accounts', route: '/(tabs)/accounts' },
          { emoji: '🛒', label: 'Purchases', route: '/purchases' },
          { emoji: '🧾', label: 'Invoices', route: '/invoices' },
          { emoji: '🥛', label: 'Products', route: '/variants' },
          { emoji: '🚚', label: 'Suppliers', route: '/suppliers' },
        ].map((action) => (
          <TouchableOpacity
            key={action.label}
            style={styles.actionBtn}
            onPress={() => router.push(action.route as any)}
            activeOpacity={0.8}
          >
            <Text style={styles.actionEmoji}>{action.emoji}</Text>
            <Text style={styles.actionLabel}>{action.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Tip */}
      <Card style={styles.tipCard}>
        <Text style={styles.tipTitle}>💡 Tip</Text>
        <Text style={styles.tipText}>
          Pull down to refresh the dashboard. Create tomorrow's orders today to
          plan your deliveries.
        </Text>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f3f4f6' },
  content: { padding: 16 },
  header: {
    backgroundColor: '#1a56db',
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
  },
  greeting: { fontSize: 22, fontWeight: '800', color: '#fff', marginBottom: 4 },
  date: { fontSize: 14, color: '#bfdbfe' },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#374151',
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
    borderRadius: 12,
    padding: 16,
    width: '47%',
    borderLeftWidth: 4,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  statEmoji: { fontSize: 24, marginBottom: 8 },
  statValue: { fontSize: 22, fontWeight: '800', marginBottom: 2 },
  statLabel: { fontSize: 12, color: '#6b7280', fontWeight: '600' },
  actionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },
  actionBtn: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    width: '31%',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  actionEmoji: { fontSize: 28, marginBottom: 6 },
  actionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#374151',
    textAlign: 'center',
  },
  tipCard: { backgroundColor: '#eff6ff', borderRadius: 12 },
  tipTitle: { fontWeight: '700', color: '#1e40af', marginBottom: 6 },
  tipText: { fontSize: 13, color: '#3b82f6', lineHeight: 18 },
});
