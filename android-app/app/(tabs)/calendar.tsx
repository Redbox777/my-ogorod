import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { listPlantings } from '../../src/garden/repository';
import type { Planting } from '../../src/garden/types';

export default function CalendarScreen() {
  const [plantings, setPlantings] = useState<Planting[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    listPlantings()
      .then(items => { if (active) { setPlantings(items); setError(''); } })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : 'Не удалось загрузить посадки.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []));

  return <ScrollView style={styles.page} contentContainerStyle={styles.content}>
    <Text style={styles.title}>Календарь</Text>
    <Text style={styles.subtitle}>Пока показываем сохранённые даты посева и высадки. Позже добавим уход и сбор урожая.</Text>
    {error ? <Text style={styles.error}>{error}</Text> : null}
    {loading ? <Text style={styles.helper}>Загружаем…</Text> : null}
    {!loading && !error && plantings.length === 0 ? <View style={styles.card}>
      <Text style={styles.cardTitle}>Посадок пока нет</Text>
      <Text style={styles.body}>Добавьте посадку во вкладке «Грядки» — она появится здесь.</Text>
    </View> : null}
    {plantings.map(item => <View key={item.id} style={styles.card}>
      <Text style={styles.cardTitle}>{item.crop_name}{item.variety ? ` · ${item.variety}` : ''}</Text>
      <Text style={styles.date}>{item.planted_on}</Text>
      <Text style={styles.body}>{item.bed_name}{item.quantity ? ` · ${item.quantity}` : ''}</Text>
    </View>)}
  </ScrollView>;
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F4F7F0' },
  content: { padding: 20, paddingTop: 30, paddingBottom: 36, gap: 12 },
  title: { fontSize: 27, fontWeight: '800', color: '#263A28' },
  subtitle: { color: '#71806D', lineHeight: 20 },
  card: { backgroundColor: '#FFF', borderRadius: 17, padding: 16, borderColor: '#E7EDE3', borderWidth: 1, gap: 6 },
  cardTitle: { color: '#314A31', fontSize: 16, fontWeight: '700' },
  date: { color: '#477A45', fontWeight: '800', fontSize: 14 },
  body: { color: '#71806D', lineHeight: 19, fontSize: 13 },
  helper: { color: '#8A9585', fontSize: 12 },
  error: { color: '#A33B32', backgroundColor: '#FCEDEA', padding: 10, borderRadius: 10 }
});