import { Stack } from 'expo-router';

export default function ShopsLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: '#1a56db' },
        headerTintColor: '#fff',
        headerTitleStyle: { fontWeight: '700' },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Shops' }} />
      <Stack.Screen name="[id]" options={{ title: 'Shop Detail' }} />
      <Stack.Screen name="pricing/[id]" options={{ title: 'Shop Price Presets' }} />
    </Stack>
  );
}
