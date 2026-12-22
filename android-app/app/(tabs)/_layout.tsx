import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

const tabs = [
  { name: 'index', title: 'Главная', icon: 'home-outline' },
  { name: 'beds', title: 'Грядки', icon: 'leaf-outline' },
  { name: 'calendar', title: 'Календарь', icon: 'calendar-outline' },
  { name: 'weather', title: 'Погода', icon: 'cloud-outline' },
  { name: 'more', title: 'Ещё', icon: 'grid-outline' }
] as const;

export default function TabLayout() {
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: '#477A45',
      tabBarInactiveTintColor: '#849080',
      tabBarStyle: { backgroundColor: '#FFFFFF', borderTopColor: '#E7EDE3', height: 62, paddingTop: 6, paddingBottom: 7 },
      tabBarLabelStyle: { fontSize: 10, fontWeight: '600' }
    }}>
      {tabs.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarIcon: ({ color, size }) => <Ionicons name={tab.icon as any} color={String(color)} size={size} />
          }}
        />
      ))}
    </Tabs>
  );
}