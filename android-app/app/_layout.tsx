import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { AppState, Pressable, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { NavigationBar } from 'expo-navigation-bar';
import { configureGardenNotifications } from '../src/garden/notificationService';
import { recordDiagnostic } from '../src/garden/repository';
import { refreshGardenWidgets } from '../src/garden/widgetService';
import { ThemeProvider, useAppTheme } from '../src/garden/theme';

function AppNavigator() {
  const { colors, isDark, t } = useAppTheme();

  useEffect(() => {
    try {
      configureGardenNotifications();
    } catch (error) {
      void recordDiagnostic('notifications.init', error);
    }

    void refreshGardenWidgets();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void refreshGardenWidgets();
    });
    return () => subscription.remove();
  }, []);

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <NavigationBar hidden />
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
        <Stack.Screen name="reference" options={{ headerShown: true, title: t('reference') }} />
        <Stack.Screen name="settings" options={{ headerShown: true, title: t('settings') }} />
        <Stack.Screen name="diagnostics" options={{ headerShown: true, title: t('diagnostics') }} />
        <Stack.Screen name="planner" options={{ headerShown: true, title: t('planner') }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return <ThemeProvider><AppNavigator /></ThemeProvider>;
}


export function ErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  useEffect(() => {
    void recordDiagnostic('app.route_error_boundary', error);
  }, [error]);

  return (
    <View style={{ flex: 1, backgroundColor: '#F4F7F0', padding: 24, justifyContent: 'center', gap: 14 }}>
      <Text style={{ color: '#263A28', fontSize: 22, fontWeight: '900' }}>Не удалось открыть этот экран</Text>
      <Text style={{ color: '#526451', fontSize: 13, lineHeight: 20 }}>
        Ошибка сохранена в журнале диагностики, если база данных доступна. Можно попробовать открыть экран ещё раз.
      </Text>
      <Pressable onPress={retry} style={{ backgroundColor: '#477A45', padding: 14, borderRadius: 12, alignItems: 'center' }}>
        <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>Повторить</Text>
      </Pressable>
    </View>
  );
}
