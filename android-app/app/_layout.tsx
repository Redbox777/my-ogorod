import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { configureGardenNotifications } from '../src/garden/notificationService';

export default function RootLayout() {
  useEffect(() => {
    // Keep app startup lightweight. Reminder restoration is performed
    // when the Calendar screen is opened, not while the first screen mounts.
    configureGardenNotifications();
  }, []);

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'none'
      }}
    >
      <Stack.Screen name="(tabs)" />
    </Stack>
  );
}
