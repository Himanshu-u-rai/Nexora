import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  Alert,
  Modal,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { getAllShops, Shop } from '../../../services/shopService';
import {
  recordShopPayment,
  recordShopPayout,
} from '../../../services/transactionService';
import { formatCurrency } from '../../../utils/formatCurrency';
import { todayISO } from '../../../utils/formatDate';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';

export default function ShopsLedgerScreen() {
  const router = useRouter();
  const [shops, setShops] = useState<Shop[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [modal, setModal] = useState<{
    visible: boolean;
    shop: Shop | null;
    mode: 'collect' | 'pay';
    amount: string;
    note: string;
  }>({ visible: false, shop: null, mode: 'collect', amount: '', note: '' });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const data = await getAllShops();
    setShops(data);
  }, []);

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

  const openSettlement = (shop: Shop) => {
    setModal({
      visible: true,
      shop,
      mode: shop.balance < 0 ? 'pay' : 'collect',
      amount: '',
      note: '',
    });
  };

  const handleSettlement = async () => {
    if (!modal.shop) return;
    const amount = parseFloat(modal.amount);
    if (isNaN(amount) || amount <= 0) {
      Alert.alert('Invalid', 'Enter valid amount');
      return;
    }
    setSaving(true);
    try {
      if (modal.mode === 'collect') {
        await recordShopPayment(
          modal.shop.id,
          amount,
          modal.note || 'Payment received',
          todayISO()
        );
      } else {
        await recordShopPayout(
          modal.shop.id,
          amount,
          modal.note || 'Payment sent to shop',
          todayISO()
        );
      }
      setModal({
        visible: false,
        shop: null,
        mode: 'collect',
        amount: '',
        note: '',
      });
      await load();
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not record settlement');
    } finally {
      setSaving(false);
    }
  };

  const totalReceivable = shops.reduce(
    (sum, shop) => sum + Math.max(0, shop.balance),
    0
  );
  const totalPayable = shops.reduce(
    (sum, shop) => sum + Math.max(0, -shop.balance),
    0
  );

  const renderItem = ({ item }: { item: Shop }) => (
    <Card>
      <View style={styles.row}>
        <TouchableOpacity
          style={styles.shopInfo}
          onPress={() => router.push(`/(tabs)/shops/${item.id}`)}
        >
          <Text style={styles.shopName}>{item.name}</Text>
          {item.phone ? (
            <Text style={styles.sub}>Phone: {item.phone}</Text>
          ) : null}
        </TouchableOpacity>
        <View style={styles.right}>
          {(() => {
            const isReceivable = item.balance > 0;
            const isPayable = item.balance < 0;
            const label = isReceivable
              ? `Owes ${formatCurrency(item.balance)}`
              : isPayable
              ? `You owe ${formatCurrency(Math.abs(item.balance))}`
              : 'Clear';
            const color = isReceivable ? '#dc2626' : isPayable ? '#d97706' : '#16a34a';
            return (
          <Text
            style={[
              styles.balance,
              { color },
            ]}
          >
            {label}
          </Text>
            );
          })()}
          {item.balance !== 0 ? (
            <TouchableOpacity
              style={item.balance > 0 ? styles.collectBtn : styles.payBtn}
              onPress={() => openSettlement(item)}
            >
              <Text
                style={item.balance > 0 ? styles.collectBtnText : styles.payBtnText}
              >
                {item.balance > 0 ? 'Collect →' : 'Pay →'}
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>
    </Card>
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={shops}
        keyExtractor={(i) => String(i.id)}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListHeaderComponent={
          <View>
            <Text style={styles.header}>
              To Receive from Shops: {formatCurrency(totalReceivable)}
            </Text>
            <Text style={styles.headerSub}>
              To Pay Shops: {formatCurrency(totalPayable)}
            </Text>
          </View>
        }
      />
      <Modal visible={modal.visible} transparent animationType="slide">
        <View style={styles.overlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>
              {modal.mode === 'collect'
                ? `Collect from ${modal.shop?.name}`
                : `Pay ${modal.shop?.name}`}
            </Text>
            <Text style={styles.modalSub}>
              Outstanding:{' '}
              {formatCurrency(Math.abs(modal.shop?.balance ?? 0))}
            </Text>
            <Input
              label="Amount (₹)"
              value={modal.amount}
              onChangeText={(v) => setModal({ ...modal, amount: v })}
              keyboardType="decimal-pad"
              placeholder={
                modal.mode === 'collect'
                  ? 'Enter amount collected'
                  : 'Enter amount paid'
              }
            />
            <Input
              label="Note"
              value={modal.note}
              onChangeText={(v) => setModal({ ...modal, note: v })}
              placeholder={
                modal.mode === 'collect'
                  ? 'e.g. Cash received'
                  : 'e.g. UPI sent'
              }
            />
            <View style={styles.modalBtns}>
              <Button
                label="Cancel"
                variant="outline"
                onPress={() =>
                  setModal({
                    visible: false,
                    shop: null,
                    mode: 'collect',
                    amount: '',
                    note: '',
                  })
                }
                style={{ flex: 1, marginRight: 8 }}
              />
              <Button
                label={modal.mode === 'collect' ? 'Collect' : 'Pay'}
                onPress={handleSettlement}
                loading={saving}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f3f4f6' },
  list: { padding: 16 },
  header: {
    fontSize: 15,
    fontWeight: '800',
    color: '#374151',
  },
  headerSub: {
    fontSize: 13,
    fontWeight: '700',
    color: '#6b7280',
    marginBottom: 12,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  shopInfo: { flex: 1 },
  shopName: { fontSize: 15, fontWeight: '700', color: '#111827' },
  sub: { fontSize: 12, color: '#9ca3af', marginTop: 2 },
  right: { alignItems: 'flex-end', gap: 6 },
  balance: { fontSize: 14, fontWeight: '800' },
  collectBtn: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  collectBtnText: { color: '#166534', fontSize: 13, fontWeight: '700' },
  payBtn: {
    backgroundColor: '#fee2e2',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  payBtnText: { color: '#991b1b', fontSize: 13, fontWeight: '700' },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalBox: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 24,
    paddingBottom: 40,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#111827', marginBottom: 4 },
  modalSub: { fontSize: 14, color: '#6b7280', marginBottom: 16 },
  modalBtns: { flexDirection: 'row', marginTop: 8 },
});
