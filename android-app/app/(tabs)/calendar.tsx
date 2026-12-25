import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, router } from 'expo-router';
import { listPlantings, listCompletedGardenTasks, setGardenTaskCompleted, getGardenRemindersEnabled, setGardenRemindersEnabled, recordDiagnostic } from '../../src/garden/repository';
import { buildPlantingEvents, formatGardenDate, sortGardenEvents, type GardenEvent } from '../../src/garden/calendarEngine';
import { getGardenReminderPermission, requestGardenReminderPermission, sendTestGardenNotification, refreshGardenRemindersFromDatabase } from '../../src/garden/notificationService';
import { useAppTheme } from '../../src/garden/theme';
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
  if (kind === 'watering_check') return 'ВЛАЖНОСТЬ ПОЧВЫ';
  return 'УХОД';
}

export default function CalendarScreen() {
  const { colors, language } = useAppTheme();
  const styles = createStyles(colors);
  const [plantings, setPlantings] = useState<Planting[]>([]);
  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [remindersEnabled, setRemindersEnabledState] = useState(false);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [scheduledCount, setScheduledCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [savingTaskId, setSavingTaskId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [showAll, setShowAll] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      listPlantings(),
      listCompletedGardenTasks(),
      getGardenRemindersEnabled(),
      getGardenReminderPermission()
    ]).then(([items, completed, enabled, permission]) => {
      if (!active) return;
      setPlantings(items);
      setCompletedIds(completed);
      setRemindersEnabledState(enabled);
      setPermissionGranted(permission);
      setError('');
    }).catch(e => {
      void recordDiagnostic('calendar.load', e);
      if (active) setError(e instanceof Error ? e.message : 'Не удалось загрузить календарь.');
    }).finally(() => {
      if (active) setLoading(false);
    });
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

  const completedSet = useMemo(() => new Set(completedIds), [completedIds]);
  const visibleEvents = showAll ? events : events.slice(0, 12);

  useEffect(() => {
    if (loading) return;
    let active = true;
    refreshGardenRemindersFromDatabase()
      .then(count => { if (active) setScheduledCount(count); })
      .catch(e => { void recordDiagnostic('calendar.reminders.sync', e); if (active) setError(e instanceof Error ? e.message : 'Не удалось обновить напоминания.'); });
    return () => { active = false; };
  }, [events, completedSet, remindersEnabled, loading, permissionGranted]);

  const toggleReminders = async () => {
    try {
      if (remindersEnabled) {
        await setGardenRemindersEnabled(false);
        setRemindersEnabledState(false);
        setScheduledCount(0);
        return;
      }
      const granted = await requestGardenReminderPermission();
      setPermissionGranted(granted);
      if (!granted) {
        Alert.alert('Уведомления отключены', 'Разрешите уведомления для приложения в настройках Android, чтобы получать напоминания.');
        return;
      }
      await setGardenRemindersEnabled(true);
      setRemindersEnabledState(true);
    } catch (e) {
      Alert.alert('Не удалось включить уведомления', e instanceof Error ? e.message : 'Попробуйте ещё раз.');
    }
  };

  const toggleTask = async (event: GardenEvent) => {
    const nextCompleted = !completedSet.has(event.id);
    setSavingTaskId(event.id);
    try {
      await setGardenTaskCompleted(event, nextCompleted);
      setCompletedIds(current => nextCompleted
        ? [...current, event.id]
        : current.filter(id => id !== event.id));
    } catch (e) {
      Alert.alert('Не удалось сохранить отметку', e instanceof Error ? e.message : 'Попробуйте ещё раз.');
    } finally {
      setSavingTaskId(null);
    }
  };

  const testNotification = async () => {
    try {
      await sendTestGardenNotification();
      Alert.alert('Тест отправлен', 'Проверьте шторку уведомлений Android.');
    } catch (e) {
      Alert.alert('Ошибка', e instanceof Error ? e.message : 'Не удалось отправить тест.');
    }
  };

  return <ScrollView style={[styles.page,{backgroundColor:colors.background}]} contentContainerStyle={styles.content}>
    <Text style={[styles.title,{color:colors.text}]}>Календарь работ</Text>
    <Pressable onPress={() => router.push('/planner')} style={[styles.moreButton,{backgroundColor:colors.surfaceAlt}]}><Text style={[styles.moreText,{color:colors.accent}]}>Открыть планировщик задач →</Text></Pressable>
    <Text style={[styles.subtitle,{color:colors.textSecondary}]}>Сроки рассчитываются отдельно для каждой сохранённой посадки — с учётом её даты, культуры и грядки.</Text>
    {error ? <Text style={[styles.error,{color:colors.danger,backgroundColor:colors.surfaceAlt}]}>{error}</Text> : null}
    {loading ? <Text style={[styles.helper,{color:colors.muted}]}>Загружаем посадки…</Text> : null}

    <View style={[styles.reminderCard,{backgroundColor:colors.surfaceAlt}]}>
      <View style={styles.reminderHeader}>
        <View style={styles.flex}>
          <Text style={[styles.reminderTitle,{color:colors.text}]}>Напоминания на телефоне</Text>
          <Text style={[styles.body,{color:colors.textSecondary}]}>{remindersEnabled
            ? `Включены · запланировано напоминаний: ${scheduledCount}`
            : 'Выключены. Напоминания будут приходить по задачам, которые вы выбрали в планировщике.'}</Text>
        </View>
        <Pressable onPress={toggleReminders} style={[styles.toggle, { backgroundColor: remindersEnabled ? colors.primary : colors.surfaceAlt, borderColor: colors.border, borderWidth: 1 }]}>
          <Text style={[styles.toggleText, { color: remindersEnabled ? colors.primaryText : colors.text }]}>{remindersEnabled ? 'Вкл.' : 'Выкл.'}</Text>
        </Pressable>
      </View>
      {remindersEnabled ? <Pressable onPress={testNotification} style={[styles.testButton,{backgroundColor:colors.surface}]}>
        <Text style={[styles.testButtonText,{color:colors.accent}]}>Отправить тестовое уведомление</Text>
      </Pressable> : null}
      {!permissionGranted && remindersEnabled ? <Text style={[styles.permissionNote,{color:colors.warning}]}>Android не подтвердил разрешение. Проверьте настройки уведомлений приложения.</Text> : null}
    </View>

    {!loading && !error && plantings.length === 0 ? <View style={[styles.card,{backgroundColor:colors.surface,borderColor:colors.border}]}>
      <Text style={[styles.cardTitle,{color:colors.text}]}>Посадок пока нет</Text>
      <Text style={[styles.body,{color:colors.textSecondary}]}>Добавьте культуру во вкладке «Грядки». После этого здесь появятся расчётные даты сбора и ухода.</Text>
    </View> : null}

    {!loading && plantings.length > 0 ? <>
      <View style={[styles.summary,{backgroundColor:colors.surfaceAlt}]}>
        <Text style={[styles.summaryNumber,{color:colors.primary}]}>{events.length}</Text>
        <View style={styles.flex}>
          <Text style={[styles.summaryTitle,{color:colors.text}]}>Предстоящих событий</Text>
          <Text style={[styles.summaryText,{color:colors.textSecondary}]}>По {plantings.length} сохранённым посадкам · выполнено: {events.filter(event => completedSet.has(event.id)).length}</Text>
        </View>
      </View>
      {events.length === 0 ? <View style={[styles.card,{backgroundColor:colors.surface,borderColor:colors.border}]}><Text style={[styles.cardTitle,{color:colors.text}]}>Ближайших событий пока нет</Text></View> : null}
      {visibleEvents.map(event => {
        const completed = completedSet.has(event.id);
        return <View key={event.id} style={[styles.eventCard, { backgroundColor: colors.surface, borderColor: colors.border }, completed && styles.eventCompleted]}>
          <View style={styles.eventTop}>
            <Text style={[styles.eventType, { color: eventColor(event.kind) }]}>{eventLabel(event.kind)}</Text>
            <Text style={[styles.eventDate,{color:colors.accent}]}>{formatGardenDate(event.date)}</Text>
          </View>
          <Text style={[styles.cardTitle, { color: colors.text }, completed && { color: colors.muted }]}>{event.title}</Text>
          <Text style={[styles.cropLine,{color:colors.textSecondary}]}>{event.cropName} · {event.bedName}</Text>
          {event.endDate ? <Text style={[styles.range,{color:colors.accent}]}>Ориентировочное окно: {formatGardenDate(event.date)} — {formatGardenDate(event.endDate)}</Text> : null}
          <Text style={[styles.body,{color:colors.textSecondary}]}>{event.details}</Text>
          <Pressable disabled={savingTaskId === event.id} onPress={() => toggleTask(event)} style={[styles.completeButton, completed && styles.undoButton]}>
            <Text style={[styles.completeText, completed && styles.undoText]}>{savingTaskId === event.id ? 'Сохраняем…' : completed ? '✓ Выполнено · отменить' : 'Отметить выполненным'}</Text>
          </Pressable>
        </View>;
      })}
      {events.length > 12 ? <Pressable style={[styles.moreButton,{backgroundColor:colors.surfaceAlt}]} onPress={() => setShowAll(value => !value)}>
        <Text style={[styles.moreText,{color:colors.accent}]}>{showAll ? 'Свернуть список' : `Показать все события (${events.length})`}</Text>
      </Pressable> : null}
      <Text style={[styles.disclaimer,{color:colors.muted}]}>Все даты предварительные. Для культур, у которых срок указан «от всходов», календарь добавляет ориентировочный период прорастания. Погода, сорт, способ выращивания и фактические всходы могут сдвинуть сроки. Напоминания локальные — интернет для их доставки не нужен.</Text>
    </> : null}
  </ScrollView>;
}

function createStyles(colors: ReturnType<typeof useAppTheme>['colors']) { return StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { padding: 18, paddingTop: 28, paddingBottom: 36, gap: 12 },
  title: { fontSize: 27, fontWeight: '800', color: colors.text },
  subtitle: { color: colors.textSecondary, lineHeight: 20 },
  card: { backgroundColor: colors.surface, borderRadius: 17, padding: 16, borderColor: colors.border, borderWidth: 1, gap: 6 },
  cardTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  body: { color: colors.textSecondary, lineHeight: 19, fontSize: 13 },
  helper: { color: colors.muted, fontSize: 12 },
  error: { color: colors.danger, backgroundColor: colors.subtle, padding: 10, borderRadius: 10 },
  summary: { backgroundColor: colors.surfaceAlt, borderRadius: 16, padding: 15, flexDirection: 'row', alignItems: 'center', gap: 13 },
  summaryNumber: { color: colors.primary, fontSize: 30, fontWeight: '900' },
  summaryTitle: { color: colors.text, fontWeight: '800', fontSize: 14 },
  summaryText: { color: colors.textSecondary, fontSize: 12, marginTop: 3 },
  flex: { flex: 1 },
  reminderCard: { backgroundColor: colors.surfaceAlt, borderRadius: 16, padding: 15, gap: 10 },
  reminderHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  reminderTitle: { color: colors.text, fontSize: 15, fontWeight: '800', marginBottom: 4 },
  toggle: { backgroundColor: colors.border, paddingHorizontal: 15, paddingVertical: 9, borderRadius: 20 },
  toggleOn: { backgroundColor: colors.primary },
  toggleText: { color: colors.textSecondary, fontSize: 12, fontWeight: '800' },
  toggleTextOn: { color: colors.primaryText },
  testButton: { backgroundColor: colors.surface, borderRadius: 10, padding: 10, alignItems: 'center' },
  testButtonText: { color: colors.primary, fontWeight: '800', fontSize: 12 },
  permissionNote: { color: colors.warning, fontSize: 11 },
  eventCard: { backgroundColor: colors.surface, borderRadius: 16, padding: 15, borderColor: colors.border, borderWidth: 1, gap: 6 },
  eventCompleted: { backgroundColor: colors.surfaceAlt, borderColor: colors.inputBorder },
  eventTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  eventType: { fontSize: 10, fontWeight: '900', letterSpacing: 0.6 },
  eventDate: { color: colors.primary, fontWeight: '800', fontSize: 12 },
  cropLine: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  range: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  completedText: { color: colors.muted, textDecorationLine: 'line-through' },
  completeButton: { backgroundColor: colors.surfaceAlt, borderRadius: 10, padding: 11, alignItems: 'center', marginTop: 4 },
  completeText: { color: colors.primary, fontSize: 12, fontWeight: '800' },
  undoButton: { backgroundColor: colors.surfaceAlt },
  undoText: { color: colors.textSecondary },
  moreButton: { backgroundColor: colors.surfaceAlt, padding: 13, borderRadius: 12, alignItems: 'center' },
  moreText: { color: colors.accent, fontWeight: '800', fontSize: 13 },
  disclaimer: { color: colors.muted, fontSize: 11, lineHeight: 16, paddingHorizontal: 2 }
}); }
