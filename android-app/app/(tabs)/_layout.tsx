import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../src/garden/theme';

const tabs = [
  { name: 'index', titleKey: 'home', icon: 'home-outline' },
  { name: 'beds', titleKey: 'garden', icon: 'leaf-outline' },
  { name: 'calendar', titleKey: 'calendar', icon: 'calendar-outline' },
  { name: 'diary', titleKey: 'diary', icon: 'book-outline' },
  { name: 'more', titleKey: 'more', icon: 'grid-outline' }
] as const;

export default function TabLayout() {
  const { colors, t } = useAppTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 66,
          paddingTop: 7,
          paddingBottom: 8,
          elevation: 10
        },
        tabBarLabelStyle: { fontSize: 10, fontWeight: '700' },
        tabBarHideOnKeyboard: true
      }}
    >
      <Tabs.Screen name="weather" options={{ href: null, title: t('weather') }} />
      {tabs.map(tab => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: t(tab.titleKey),
            tabBarIcon: ({ color, size, focused }) => (
              <Ionicons name={tab.icon as any} color={String(color)} size={focused ? size + 2 : size} />
            )
          }}
        />
      ))}
    </Tabs>
  );
}
