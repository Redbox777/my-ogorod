import { StyleSheet, Text, View } from 'react-native';

export default function CalendarScreen() {
  return <View style={styles.page}>
    <Text style={styles.title}>Календарь</Text>
    <Text style={styles.subtitle}>Посадки, уход, повторные посевы и сбор урожая.</Text>
    <View style={styles.card}>
      <Text style={styles.cardTitle}>План пока пуст</Text>
      <Text style={styles.body}>Когда появятся посадки, здесь будут календарные события и напоминания.</Text>
    </View>
  </View>;
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F4F7F0', padding: 20, paddingTop: 30, gap: 12 },
  title: { fontSize: 27, fontWeight: '800', color: '#263A28' },
  subtitle: { color: '#71806D', lineHeight: 20 },
  card: { backgroundColor: '#FFF', borderRadius: 18, padding: 18, borderColor: '#E7EDE3', borderWidth: 1, gap: 8, marginTop: 8 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#314A31' },
  body: { color: '#71806D', lineHeight: 20 }
});