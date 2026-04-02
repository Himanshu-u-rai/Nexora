import { Stack } from 'expo-router';

export default function SuppliersLayout() {
  return (
    <Stack screenOptions={{
      headerStyle: { backgroundColor: '#1a56db' },
      headerTintColor: '#fff',
      headerTitleStyle: { fontWeight: '700' },
    }}>
      <Stack.Screen name="index" options={{ title: 'Suppliers' }} />
      <Stack.Screen name="[id]" options={{ title: 'Supplier Detail' }} />
      <Stack.Screen name="pricing/[id]" options={{ title: 'Supplier Price Presets' }} />
      <Stack.Screen name="crates/index" options={{ title: 'Manage Crates' }} />
      <Stack.Screen name="crates/[id]" options={{ title: 'Supplier Crates' }} />
    </Stack>
  );
}
