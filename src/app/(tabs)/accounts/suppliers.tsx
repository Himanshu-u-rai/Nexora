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
import { getAllSuppliers, Supplier } from '../../../services/supplierService';
import {
  recordSupplierCollection,
  recordSupplierPayment,
} from '../../../services/transactionService';
import { formatCurrency } from '../../../utils/formatCurrency';
import { todayISO } from '../../../utils/formatDate';
import Card from '../../../components/ui/Card';
import Button from '../../../components/ui/Button';
import Input from '../../../components/ui/Input';

export default function SuppliersLedgerScreen() {
  const router = useRouter();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [modal, setModal] = useState<{
    visible: boolean;
    supplier: Supplier | null;
    mode: 'pay' | 'collect';
    amount: string;
    note: string;
  }>({ visible: false, supplier: null, mode: 'pay', amount: '', note: '' });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const data = await getAllSuppliers();
    setSuppliers(data);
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

  const openSettlement = (sup: Supplier) => {
    setModal({
      visible: true,
      supplier: sup,
      mode: sup.balance < 0 ? 'collect' : 'pay',
      amount: '',
      note: '',
    });
  };

  const handleSettlement = async () => {
    if (!modal.supplier) return;
    const amount = parseFloat(modal.amount);
    if (isNaN(amount) || amount <= 0) {
      Alert.alert('Invalid', 'Enter valid amount');
      return;
    }
    setSaving(true);
    try {
      if (modal.mode === 'pay') {
        await recordSupplierPayment(
          modal.supplier.id,
          amount,
          modal.note || 'Supplier payment',
          todayISO()
        );
      } else {
        await recordSupplierCollection(
          modal.supplier.id,
          amount,
          modal.note || 'Payment received from supplier',
          todayISO()
        );
      }
      setModal({
        visible: false,
        supplier: null,
        mode: 'pay',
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

  const totalPayable = suppliers.reduce(
    (sum, supplier) => sum + Math.max(0, supplier.balance),
    0
  );
  const totalReceivable = suppliers.reduce(
    (sum, supplier) => sum + Math.max(0, -supplier.balance),
    0
  );

  const renderItem = ({ item }: { item: Supplier }) => (
    <Card>
      <View style={styles.row}>
        <TouchableOpacity
          style={styles.supInfo}
          onPress={() => router.push(`/suppliers/${item.id}`)}
        >
          <Text style={styles.supName}>{item.name}</Text>
          {item.phone ? (
            <Text style={styles.sub}>Phone: {item.phone}</Text>
          ) : null}
        </TouchableOpacity>
        <View style={styles.right}>
          {(() => {
            const isPayable = item.balance > 0;
            const isReceivable = item.balance < 0;
            const label = isPayable
              ? `Owe ${formatCurrency(item.balance)}`
              : isReceivable
              ? `Supplier owes ${formatCurrency(Math.abs(item.balance))}`
              : 'Settled';
            const color = isPayable ? '#dc2626' : isReceivable ? '#1d4ed8' : '#16a34a';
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
              style={item.balance > 0 ? styles.payBtn : styles.collectBtn}
              onPress={() => openSettlement(item)}
            >
              <Text
                style={item.balance > 0 ? styles.payBtnText : styles.collectBtnText}
              >
                {item.balance > 0 ? 'Pay →' : 'Collect →'}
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
        data={suppliers}
        keyExtractor={(i) => String(i.id)}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        ListHeaderComponent={
          <View>
            <Text style={styles.header}>
              To Pay Suppliers: {formatCurrency(totalPayable)}
            </Text>
            <Text style={styles.headerSub}>
              To Receive from Suppliers: {formatCurrency(totalReceivable)}
            </Text>
          </View>
        }
      />
      <Modal visible={modal.visible} transparent animationType="slide">
        <View style={styles.overlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>
              {modal.mode === 'pay'
                ? `Pay ${modal.supplier?.name}`
                : `Collect from ${modal.supplier?.name}`}
            </Text>
            <Text style={styles.modalSub}>
              Outstanding:{' '}
              {formatCurrency(Math.abs(modal.supplier?.balance ?? 0))}
            </Text>
            <Input
              label="Amount (₹)"
              value={modal.amount}
              onChangeText={(v) => setModal({ ...modal, amount: v })}
              keyboardType="decimal-pad"
              placeholder={
                modal.mode === 'pay'
                  ? 'Enter amount paid'
                  : 'Enter amount collected'
              }
            />
            <Input
              label="Note"
              value={modal.note}
              onChangeText={(v) => setModal({ ...modal, note: v })}
              placeholder={
                modal.mode === 'pay'
                  ? 'e.g. Bank transfer'
                  : 'e.g. Cash received'
              }
            />
            <View style={styles.modalBtns}>
              <Button
                label="Cancel"
                variant="outline"
                onPress={() =>
                  setModal({
                    visible: false,
                    supplier: null,
                    mode: 'pay',
                    amount: '',
                    note: '',
                  })
                }
                style={{ flex: 1, marginRight: 8 }}
              />
              <Button
                label={modal.mode === 'pay' ? 'Pay' : 'Collect'}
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
  supInfo: { flex: 1 },
  supName: { fontSize: 15, fontWeight: '700', color: '#111827' },
  sub: { fontSize: 12, color: '#9ca3af', marginTop: 2 },
  right: { alignItems: 'flex-end', gap: 6 },
  balance: { fontSize: 14, fontWeight: '800' },
  payBtn: {
    backgroundColor: '#fee2e2',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  payBtnText: { color: '#991b1b', fontSize: 13, fontWeight: '700' },
  collectBtn: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  collectBtnText: { color: '#166534', fontSize: 13, fontWeight: '700' },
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
