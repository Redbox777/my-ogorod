import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { configureGardenNotifications } from '../src/garden/notificationService';

export default function RootLayout() {
  useEffect(() => {
    configureGardenNotifications();
  }, []);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
    </Stack>
  );
}
