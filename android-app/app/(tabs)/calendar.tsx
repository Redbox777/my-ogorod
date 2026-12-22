import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { listPlantings } from '../../src/garden/repository';
import { buildPlantingEvents, formatGardenDate, sortGardenEvents, type GardenEvent } from '../../src/garden/calendarEngine';
import type { Planting } from '../../src/garden/types';

function todayLocal() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function eventColor(kind: GardenEvent['kind']) {
  if (kind === 'harvest') return '#477A45';
  if (kind === 'repeat_sowing') return '#47758A';
  if (kind === 'thinning') return '#A87935';
  if (kind === 'watering_check') return '#4C83A0';
  return '#78836D';
}

function eventLabel(kind: GardenEvent['kind']) {
  if (kind === 'harvest') return 'УРОЖАЙ';
  if (kind === 'repeat_sowing') return 'ПОВТОРНЫЙ ПОСЕВ';
  if (kind === 'thinning') return 'ПРОРЕЖИВАНИЕ';
  if (kind === 'watering_check') return 'ПОЛИВ / ВЛАЖНОСТЬ';
  return 'УХОД';
}

export default function CalendarScreen() {
  const [plantings, setPlantings] = useState<Planting[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showAll, setShowAll] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    listPlantings()
      .then(items => { if (active) { setPlantings(items); setError(''); } })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : 'Не удалось загрузить посадки.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []));

  const events = useMemo(() => {
    const all = plantings.flatMap(planting => buildPlantingEvents(planting,
      planting.crop_catalog_id && planting.catalog_slug ? {
        slug: planting.catalog_slug,
        category: planting.catalog_category ?? '',
        days_to_harvest_min: planting.catalog_harvest_min,
        days_to_harvest_max: planting.catalog_harvest_max,
        harvest_basis: planting.catalog_harvest_basis ?? '',
        repeat_sowing_days: planting.catalog_repeat_sowing_days
      } : null
    ));
    const today = todayLocal();
    return sortGardenEvents(all).filter(event => event.date >= today);
  }, [plantings]);

  const visibleEvents = showAll ? events : events.slice(0, 12);

  return <ScrollView style={styles.page} contentContainerStyle={styles.content}>
    <Text style={styles.title}>Календарь работ</Text>
    <Text style={styles.subtitle}>Сроки рассчитываются отдельно для каждой сохранённой посадки — с учётом её даты, культуры и грядки.</Text>
    {error ? <Text style={styles.error}>{error}</Text> : null}
    {loading ? <Text style={styles.helper}>Загружаем посадки…</Text> : null}

    {!loading && !error && plantings.length === 0 ? <View style={styles.card}>
      <Text style={styles.cardTitle}>Посадок пока нет</Text>
      <Text style={styles.body}>Добавьте культуру во вкладке «Грядки». После этого здесь появятся расчётные даты сбора и ухода.</Text>
    </View> : null}

    {!loading && plantings.length > 0 ? <>
      <View style={styles.summary}>
        <Text style={styles.summaryNumber}>{events.length}</Text>
        <View style={styles.flex}>
          <Text style={styles.summaryTitle}>Предстоящих событий</Text>
          <Text style={styles.summaryText}>По {plantings.length} сохранённым посадкам</Text>
        </View>
      </View>
      {events.length === 0 ? <View style={styles.card}><Text style={styles.cardTitle}>Ближайших событий пока нет</Text></View> : null}
      {visibleEvents.map(event => <View key={event.id} style={styles.eventCard}>
        <View style={styles.eventTop}>
          <Text style={[styles.eventType, { color: eventColor(event.kind) }]}>{eventLabel(event.kind)}</Text>
          <Text style={styles.eventDate}>{formatGardenDate(event.date)}</Text>
        </View>
        <Text style={styles.cardTitle}>{event.title}</Text>
        <Text style={styles.cropLine}>{event.cropName} · {event.bedName}</Text>
        {event.endDate ? <Text style={styles.range}>Ориентировочное окно: {formatGardenDate(event.date)} — {formatGardenDate(event.endDate)}</Text> : null}
        <Text style={styles.body}>{event.details}</Text>
      </View>)}
      {events.length > 12 ? <Pressable style={styles.moreButton} onPress={() => setShowAll(value => !value)}>
        <Text style={styles.moreText}>{showAll ? 'Свернуть список' : `Показать все события (${events.length})`}</Text>
      </Pressable> : null}
      <Text style={styles.disclaimer}>Все даты предварительные. Для культур, у которых срок указан «от всходов», календарь добавляет ориентировочный период прорастания. Погода, сорт, способ выращивания и фактические всходы могут сдвинуть сроки.</Text>
    </> : null}
  </ScrollView>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F4F7F0' },
  content: { padding: 18, paddingTop: 28, paddingBottom: 36, gap: 12 },
  title: { fontSize: 27, fontWeight: '800', color: '#263A28' },
  subtitle: { color: '#71806D', lineHeight: 20 },
  card: { backgroundColor: '#FFF', borderRadius: 17, padding: 16, borderColor: '#E7EDE3', borderWidth: 1, gap: 6 },
  cardTitle: { color: '#314A31', fontSize: 16, fontWeight: '700' },
  body: { color: '#71806D', lineHeight: 19, fontSize: 13 },
  helper: { color: '#8A9585', fontSize: 12 },
  error: { color: '#A33B32', backgroundColor: '#FCEDEA', padding: 10, borderRadius: 10 },
  summary: { backgroundColor: '#E8F0E3', borderRadius: 16, padding: 15, flexDirection: 'row', alignItems: 'center', gap: 13 },
  summaryNumber: { color: '#477A45', fontSize: 30, fontWeight: '900' },
  summaryTitle: { color: '#314A31', fontWeight: '800', fontSize: 14 },
  summaryText: { color: '#71806D', fontSize: 12, marginTop: 3 },
  flex: { flex: 1 },
  eventCard: { backgroundColor: '#FFF', borderRadius: 16, padding: 15, borderColor: '#E7EDE3', borderWidth: 1, gap: 6 },
  eventTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  eventType: { fontSize: 10, fontWeight: '900', letterSpacing: 0.6 },
  eventDate: { color: '#477A45', fontWeight: '800', fontSize: 12 },
  cropLine: { color: '#71806D', fontSize: 12, fontWeight: '600' },
  range: { color: '#477A45', fontSize: 12, fontWeight: '700' },
  moreButton: { backgroundColor: '#E5EEDF', padding: 13, borderRadius: 12, alignItems: 'center' },
  moreText: { color: '#365D34', fontWeight: '800', fontSize: 13 },
  disclaimer: { color: '#899384', fontSize: 11, lineHeight: 16, paddingHorizontal: 2 }
});
