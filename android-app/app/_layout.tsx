import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { configureGardenNotifications } from '../src/garden/notificationService';
import { recordDiagnostic } from '../src/garden/repository';
import { ThemeProvider, useAppTheme } from '../src/garden/theme';

function AppNavigator() {
  const { colors, isDark } = useAppTheme();

  useEffect(() => {
    try {
      configureGardenNotifications();
    } catch (error) {
      void recordDiagnostic('notifications.init', error);
    }
  }, []);

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
          contentStyle: { backgroundColor: colors.background },
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
          headerTitleStyle: { color: colors.text }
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

export default function RootLayout() {
  return <ThemeProvider><AppNavigator /></ThemeProvider>;
}
