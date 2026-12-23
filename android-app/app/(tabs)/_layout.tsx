import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

const tabs = [
  { name: 'index', title: 'Главная', icon: 'home-outline' },
  { name: 'beds', title: 'Огород', icon: 'leaf-outline' },
  { name: 'calendar', title: 'Календарь', icon: 'calendar-outline' },
  { name: 'diary', title: 'Дневник', icon: 'book-outline' },
  { name: 'more', title: 'Ещё', icon: 'grid-outline' }
] as const;

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#477A45',
        tabBarInactiveTintColor: '#849080',
        tabBarStyle: {
          backgroundColor: '#FFFFFF',
          borderTopColor: '#E2EADF',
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
      {tabs.map(tab => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarIcon: ({ color, size, focused }) => (
              <Ionicons name={tab.icon as any} color={String(color)} size={focused ? size + 2 : size} />
            )
          }}
        />
      ))}
    </Tabs>
  );
}
