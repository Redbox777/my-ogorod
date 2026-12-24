import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { configureGardenNotifications } from '../src/garden/notificationService';
import { recordDiagnostic } from '../src/garden/repository';

export default function RootLayout() {
  useEffect(() => {
    try {
      configureGardenNotifications();
    } catch (error) {
      void recordDiagnostic('notifications.init', error);
    }
  }, []);

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
          contentStyle: { backgroundColor: '#F4F7F0' }
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="reference" options={{ headerShown: true, title: 'Справочник растений' }} />
        <Stack.Screen name="settings" options={{ headerShown: true, title: 'Настройки' }} />
        <Stack.Screen name="diagnostics" options={{ headerShown: true, title: 'Диагностика' }} />
        <Stack.Screen name="planner" options={{ headerShown: true, title: 'Планировщик задач' }} />
      </Stack>
    </>
  );
}
