import { Stack } from 'expo-router';

export default function TenantLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: '#0f4c81' },
        headerTintColor: '#fff',
        headerTitleStyle: { fontWeight: '700', fontSize: 16 },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Select Business' }} />
    </Stack>
  );
}
