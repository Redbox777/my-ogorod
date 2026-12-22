import { Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

export default function ReferenceScreen() {
  return <View style={styles.page}>
    <Stack.Screen options={{ title: 'Справочник', headerShown: true, headerTintColor: '#314A31' }} />
    <Text style={styles.title}>Справочник растений</Text>
    <Text style={styles.body}>Здесь появится локальный каталог культур: сроки посева, уход, полив, освещение, почва, урожай и совместимость растений.</Text>
  </View>;
}
const styles = StyleSheet.create({ page: { flex: 1, backgroundColor: '#F4F7F0', padding: 20, gap: 12 }, title: { fontSize: 24, fontWeight: '800', color: '#263A28' }, body: { color: '#71806D', lineHeight: 22 } });