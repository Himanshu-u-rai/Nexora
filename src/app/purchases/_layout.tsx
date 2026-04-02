import { Stack } from 'expo-router';

export default function PurchasesLayout() {
  return (
    <Stack screenOptions={{
      headerStyle: { backgroundColor: '#1a56db' },
      headerTintColor: '#fff',
      headerTitleStyle: { fontWeight: '700' },
    }}>
      <Stack.Screen name="index" options={{ title: 'Purchase Records' }} />
      <Stack.Screen name="create" options={{ title: 'New Purchase' }} />
      <Stack.Screen name="[id]" options={{ title: 'Purchase Detail' }} />
    </Stack>
  );
}
