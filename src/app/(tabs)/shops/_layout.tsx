import { Stack } from 'expo-router';

export default function ShopsLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: '#0f4c81' },
        headerTintColor: '#fff',
        headerTitleStyle: { fontWeight: '700', fontSize: 16 },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Shops' }} />
      <Stack.Screen name="[id]" options={{ title: 'Shop Detail' }} />
      <Stack.Screen name="pricing/[id]" options={{ title: 'Shop Price Presets' }} />
    </Stack>
  );
}
