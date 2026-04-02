import { Stack } from 'expo-router';

export default function AccountsLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: '#1a56db' },
        headerTintColor: '#fff',
        headerTitleStyle: { fontWeight: '700' },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Accounts' }} />
      <Stack.Screen name="shops" options={{ title: 'Shop Ledger' }} />
      <Stack.Screen name="suppliers" options={{ title: 'Supplier Ledger' }} />
    </Stack>
  );
}
