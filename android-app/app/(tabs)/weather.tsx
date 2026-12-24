import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../src/garden/theme';

export default function WeatherScreen() {
  const { colors } = useAppTheme();
  return <View style={[styles.page,{backgroundColor:colors.background}]}>
    <Text style={[styles.title,{color:colors.text}]}>Погода</Text>
    <Text style={[styles.subtitle,{color:colors.textSecondary}]}>Прогноз для вашего участка.</Text>
    <View style={[styles.card,{backgroundColor:colors.surface,borderColor:colors.border}]}>
      <Text style={[styles.cardTitle,{color:colors.text}]}>Погода ещё не подключена</Text>
      <Text style={[styles.body,{color:colors.textSecondary}]}>На следующем этапе подключим Open-Meteo: текущие условия, почасовой прогноз и прогноз на 7 дней.</Text>
      <Text style={[styles.note,{color:colors.muted}]}>При отсутствии интернета приложение будет показывать последний сохранённый прогноз.</Text>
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