import { StyleSheet, Text, View } from 'react-native';

export default function WeatherScreen() {
  return <View style={styles.page}>
    <Text style={styles.title}>Погода</Text>
    <Text style={styles.subtitle}>Прогноз для вашего участка.</Text>
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Погода ещё не подключена</Text>
      <Text style={styles.body}>На следующем этапе подключим Open-Meteo: текущие условия, почасовой прогноз и прогноз на 7 дней.</Text>
      <Text style={styles.note}>При отсутствии интернета приложение будет показывать последний сохранённый прогноз.</Text>
    </View>
  </View>;
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F4F7F0', padding: 20, paddingTop: 30, gap: 12 },
  title: { fontSize: 27, fontWeight: '800', color: '#263A28' },
  subtitle: { color: '#71806D', lineHeight: 20 },
  card: { backgroundColor: '#FFF', borderRadius: 18, padding: 18, borderColor: '#E7EDE3', borderWidth: 1, gap: 9, marginTop: 8 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#314A31' },
  body: { color: '#71806D', lineHeight: 20 },
  note: { color: '#8A9585', fontSize: 12, lineHeight: 18 }
});