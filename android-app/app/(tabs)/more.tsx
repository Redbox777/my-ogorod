import { router } from 'expo-router';
import { StyleSheet, Text, Pressable, View } from 'react-native';

const items = [
  { title: 'Справочник растений', route: '/reference', description: 'Посев, уход и сбор урожая' },
  { title: 'Дневник', route: '/diary', description: 'Записи и история работ' },
  { title: 'Настройки', route: '/settings', description: 'Местоположение, уведомления и резервная копия' }
] as const;

export default function MoreScreen() {
  return <View style={styles.page}>
    <Text style={styles.title}>Ещё</Text>
    {items.map(item => <Pressable key={item.route} onPress={() => router.push(item.route)} style={styles.card}>
      <Text style={styles.cardTitle}>{item.title}</Text>
      <Text style={styles.body}>{item.description}</Text>
    </Pressable>)}
  </View>;
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F4F7F0', padding: 20, paddingTop: 30, gap: 12 },
  title: { fontSize: 27, fontWeight: '800', color: '#263A28', marginBottom: 4 },
  card: { backgroundColor: '#FFF', borderRadius: 16, padding: 17, borderColor: '#E7EDE3', borderWidth: 1, gap: 5 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#314A31' },
  body: { color: '#71806D', lineHeight: 19, fontSize: 13 }
});