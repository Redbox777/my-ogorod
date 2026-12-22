import { useEffect } from 'react';
import { AppState } from 'react-native';
import { Stack } from 'expo-router';
import { configureGardenNotifications, refreshGardenRemindersFromDatabase } from '../src/garden/notificationService';

export default function RootLayout() {
  useEffect(() => {
    configureGardenNotifications();
    refreshGardenRemindersFromDatabase().catch(() => undefined);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        refreshGardenRemindersFromDatabase().catch(() => undefined);
      }
    });
    return () => subscription.remove();
  }, []);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
    </Stack>
  );
}
