import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  Alert,
  TouchableOpacity,
} from 'react-native';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import {
  getPurchaseById,
  getPurchaseItems,
  deletePurchase,
  SupplierPurchase,
  PurchaseItem,
} from '../../services/purchaseService';
import { formatCurrency } from '../../utils/formatCurrency';
import { formatDate } from '../../utils/formatDate';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';

export default function PurchaseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const navigation = useNavigation();
  const router = useRouter();
  const purchaseId = Number(id);

  const [purchase, setPurchase] = useState<SupplierPurchase | null>(null);
  const [items, setItems] = useState<PurchaseItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const p = await getPurchaseById(purchaseId);
      setPurchase(p);
      if (p) {
        navigation.setOptions({ title: `Purchase #${p.id}` });
      }
      setItems(await getPurchaseItems(purchaseId));
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not load purchase details');
      setPurchase(null);
    } finally {
      setLoading(false);
    }
  }, [purchaseId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleShare = async () => {
    if (!purchase?.invoiceUri) return;
    const available = await Sharing.isAvailableAsync();
    if (!available) {
      Alert.alert('Not available', 'Sharing is not supported on this device');
      return;
    }
    await Sharing.shareAsync(purchase.invoiceUri);
  };

  const handleDelete = () => {
    Alert.alert('Delete Purchase', 'This will reverse inventory and balance. Continue?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deletePurchase(purchaseId);
            router.back();
          } catch (e: any) {
            Alert.alert('Error', e?.message || 'Could not delete purchase');
          }
        },
      },
    ]);
  };

  if (loading) {
    return <View style={styles.loading}><Text>Loading...</Text></View>;
  }

  if (!purchase) {
    return (
      <View style={styles.loading}>
        <Text style={{ marginBottom: 12 }}>Purchase not found</Text>
        <Button label="Go Back" onPress={() => router.back()} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Card>
        <View style={styles.header}>
          <View>
            <Text style={styles.supplier}>{purchase.supplierName}</Text>
            <Text style={styles.date}>{formatDate(purchase.date)}</Text>
          </View>
          <Text style={styles.total}>{formatCurrency(purchase.totalAmount)}</Text>
        </View>
      </Card>

      <Text style={styles.sectionTitle}>Items Purchased</Text>
      <Card>
        {items.map((item) => (
          <View key={item.id} style={styles.itemRow}>
            <View>
              <Text style={styles.itemName}>{item.variantName}</Text>
              <Text style={styles.itemSub}>{item.quantity} × {formatCurrency(item.price)}</Text>
            </View>
            <Text style={styles.itemTotal}>{formatCurrency(item.quantity * item.price)}</Text>
          </View>
        ))}
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total Cost</Text>
          <Text style={styles.totalValue}>{formatCurrency(purchase.totalAmount)}</Text>
        </View>
      </Card>

      {/* Invoice Document */}
      {purchase.invoiceUri && (
        <Card style={styles.docCard}>
          <Text style={styles.docTitle}>📎 Attached Document</Text>
          <Text style={styles.docPath}>
            {purchase.invoiceUri.split('/').pop()}
          </Text>
          <Button label="📤 Share Document" variant="outline" onPress={handleShare} fullWidth style={{ marginTop: 8 }} />
        </Card>
      )}

      <Button
        label="🗑 Delete Purchase"
        onPress={handleDelete}
        variant="danger"
        fullWidth
        style={{ marginTop: 8, marginBottom: 30 }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f3f4f6' },
  content: { padding: 16 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  supplier: { fontSize: 18, fontWeight: '800', color: '#111827' },
  date: { fontSize: 13, color: '#9ca3af', marginTop: 4 },
  total: { fontSize: 20, fontWeight: '800', color: '#1a56db' },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#374151', marginVertical: 10 },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  itemName: { fontSize: 14, fontWeight: '700', color: '#111827' },
  itemSub: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  itemTotal: { fontSize: 14, fontWeight: '700', color: '#374151' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 12, marginTop: 4 },
  totalLabel: { fontSize: 15, fontWeight: '700', color: '#374151' },
  totalValue: { fontSize: 18, fontWeight: '800', color: '#1a56db' },
  docCard: { marginTop: 8 },
  docTitle: { fontSize: 14, fontWeight: '700', color: '#374151', marginBottom: 4 },
  docPath: { fontSize: 12, color: '#6b7280' },
});
