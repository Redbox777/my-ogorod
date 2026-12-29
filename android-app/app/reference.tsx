import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { listCropCatalog, recordDiagnostic } from '../src/garden/repository';
import type { CropCatalogItem } from '../src/garden/types';
import { useAppTheme } from '../src/garden/theme';

const ALL = 'Все';
const categoryEnglish: Record<string, string> = { 'Все': 'All', 'Бобовые': 'Legumes', 'Зелень': 'Greens', 'Капустные': 'Brassicas', 'Корнеплоды': 'Root vegetables', 'Паслёновые': 'Nightshades', 'Тыквенные': 'Cucurbits', 'Ягодные': 'Berries', 'Плодовые': 'Fruit crops', 'Луковые': 'Alliums', 'Овощные': 'Vegetables' };

export default function ReferenceScreen() {
  const { colors, language, t } = useAppTheme();
  const styles = createStyles(colors);
  const [items, setItems] = useState<CropCatalogItem[]>([]);
  const [category, setCategory] = useState(ALL);
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    listCropCatalog()
      .then(data => { if (active) setItems(data); })
      .catch(error => { void recordDiagnostic('reference.load', error); if (active) setError(language === 'ru' ? 'Не удалось загрузить справочник. Попробуйте открыть экран ещё раз.' : 'Could not load the plant reference. Please reopen this screen.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const categories = useMemo(() => [ALL, ...Array.from(new Set(items.map(item => item.category)))], [items]);
  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase(language === 'ru' ? 'ru-RU' : 'en-US');
    return items.filter(item =>
      (category === ALL || item.category === category) &&
      (!normalized || item.name.toLocaleLowerCase(language === 'ru' ? 'ru-RU' : 'en-US').includes(normalized))
    );
  }, [items, category, query, language]);

  return <View style={[styles.page,{backgroundColor:colors.background}]}>
    <Stack.Screen options={{ title: t('reference'), headerShown: true, headerTintColor: colors.text, headerStyle: { backgroundColor: colors.surface }, headerTitleStyle:{color:colors.text} }} />
    <Text style={[styles.intro,{color:colors.textSecondary}]}>{language === 'ru' ? 'Культуры, сроки выращивания и основные правила ухода.' : 'Crops, growing times and essential care guidelines.'}</Text>
    <TextInput
      value={query}
      onChangeText={setQuery}
      placeholder={language === "ru" ? "Найти культуру..." : "Search crops..."}
      placeholderTextColor={colors.muted}
      style={[styles.search,{backgroundColor:colors.input,borderColor:colors.inputBorder,color:colors.text}]}
      autoCorrect={false}
    />
    <ScrollView horizontal style={styles.filterScroll} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
      {categories.map(item => <Pressable key={item} onPress={() => { setCategory(item); setExpandedId(null); }} style={[styles.filter,{backgroundColor:category===item?colors.primary:colors.surfaceAlt,borderColor:colors.border}, category === item && styles.filterActive]}>
        <Text style={[styles.filterText,{color:category===item?colors.primaryText:colors.textSecondary}, category === item && styles.filterTextActive]}>{language === 'ru' ? item : (categoryEnglish[item] ?? item)}</Text>
      </Pressable>)}
    </ScrollView>
    {loading ? <ActivityIndicator color={colors.primary} style={styles.loader} /> :
      error ? <Text style={[styles.error,{color:colors.danger}]}>{error}</Text> :
      <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
        <Text style={[styles.count,{color:colors.muted}]}>{language === 'ru' ? 'Культур в справочнике:' : 'Crops in reference:'} {filtered.length}</Text>
        {filtered.map(item => {
          const expanded = expandedId === item.id;
          const range = item.days_to_harvest_min && item.days_to_harvest_max
            ? `${item.days_to_harvest_min}–${item.days_to_harvest_max} дней`
            : 'Зависит от способа выращивания';
          return <View key={item.id} style={[styles.card,{backgroundColor:colors.surface,borderColor:colors.border}]}>
            <Pressable onPress={() => setExpandedId(expanded ? null : item.id)} style={styles.cardHead}>
              <View style={styles.cardTitleWrap}>
                <Text style={[styles.cropName,{color:colors.text}]}>{item.name}</Text>
                <Text style={[styles.category,{color:colors.textSecondary}]}>{item.category}</Text>
              </View>
              <View style={styles.summary}>
                <Text style={[styles.summaryValue,{color:colors.accent}]}>{range}</Text>
                <Text style={[styles.summaryLabel,{color:colors.muted}]}>до первого сбора · {item.harvest_basis.toLowerCase()}</Text>
              </View>
              <Text style={[styles.chevron,{color:colors.accent}]}>{expanded ? '−' : '+'}</Text>
            </Pressable>
            {expanded && <View style={[styles.details,{borderTopColor:colors.border}]}>
              <Detail colors={colors} styles={styles} label="Как сеять" value={item.sowing_method} />
              <Detail colors={colors} styles={styles} label="Глубина посева" value={item.sowing_depth_cm + ' см'} />
              <Detail colors={colors} styles={styles} label="Расстояние между растениями" value={item.plant_spacing_cm + ' см'} />
              <Detail colors={colors} styles={styles} label="Междурядья" value={item.row_spacing_cm + ' см'} />
              <Detail colors={colors} styles={styles} label="Освещение" value={item.sunlight} />
              <Detail colors={colors} styles={styles} label="Полив" value={item.watering} />
              <Detail colors={colors} styles={styles} label="Почва" value={item.soil} />
              <Detail colors={colors} styles={styles} label="Сбор урожая" value={item.harvest} />
              <Detail colors={colors} styles={styles} label="Повторный посев" value={item.repeat_sowing_days ? `Ориентировочно каждые ${item.repeat_sowing_days} дней` : 'Не задан; зависит от культуры и сезона'} />
              <Detail colors={colors} styles={styles} label="Примечания" value={item.care_notes} />
              {item.temperature ? <Detail colors={colors} styles={styles} label="Температурные условия" value={item.temperature} /> : null}
              {item.diseases ? <Detail colors={colors} styles={styles} label="Болезни и профилактика" value={item.diseases} /> : null}
              {item.pests ? <Detail colors={colors} styles={styles} label="Вредители" value={item.pests} /> : null}
              {item.companions ? <Detail colors={colors} styles={styles} label="Совместимость" value={item.companions} /> : null}
              {item.rotation ? <Detail colors={colors} styles={styles} label="Севооборот" value={item.rotation} /> : null}
            </View>}
          </View>;
        })}
        {!filtered.length && <Text style={[styles.empty,{color:colors.textSecondary}]}>Ничего не найдено. Попробуйте изменить запрос или категорию.</Text>}
        <Text style={[styles.disclaimer,{color:colors.muted}]}>Справочные значения ориентировочные. Перед посевом учитывайте описание конкретного сорта, местный климат и фактическую погоду.</Text>
      </ScrollView>
    }
  </View>;
}

function Detail({ label, value, colors, styles }: { label: string; value: string; colors: { text: string; textSecondary: string }; styles: ReturnType<typeof createStyles> }) {
  return <View style={styles.detailRow}>
    <Text style={[styles.detailLabel,{color:colors.textSecondary}]}>{label}</Text>
    <Text style={[styles.detailValue,{color:colors.text}]}>{value}</Text>
  </View>;
}

function createStyles(colors: ReturnType<typeof useAppTheme>['colors']) { return StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 16, paddingTop: 14 },
  intro: { color: colors.textSecondary, fontSize: 14, lineHeight: 20, marginBottom: 12 },
  search: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.inputBorder, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, color: colors.text, fontSize: 15 },
  filterScroll: { height: 56, flexGrow: 0, flexShrink: 0 },
  filters: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  filter: { height: 42, minHeight: 42, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.surfaceAlt, borderRadius: 18, paddingHorizontal: 13 },
  filterActive: { backgroundColor: colors.primary },
  filterText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  filterTextActive: { color: colors.primaryText },
  loader: { marginTop: 40 },
  error: { color: colors.danger, padding: 12 },
  list: { paddingBottom: 28, gap: 10 },
  count: { color: colors.muted, fontSize: 12, marginBottom: 2 },
  card: { backgroundColor: colors.surface, borderRadius: 15, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  cardHead: { padding: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitleWrap: { flex: 1 },
  cropName: { color: colors.text, fontSize: 16, fontWeight: '800' },
  category: { color: colors.textSecondary, fontSize: 11, marginTop: 3 },
  summary: { alignItems: 'flex-end', maxWidth: 130 },
  summaryValue: { color: colors.primary, fontWeight: '700', fontSize: 12 },
  summaryLabel: { color: colors.muted, fontSize: 9, marginTop: 3, textAlign: 'right' },
  chevron: { color: colors.primary, fontSize: 22, fontWeight: '500', width: 18, textAlign: 'center' },
  details: { borderTopWidth: 1, borderTopColor: colors.divider, paddingHorizontal: 14, paddingBottom: 12 },
  detailRow: { paddingTop: 10, gap: 3 },
  detailLabel: { color: colors.textSecondary, fontSize: 11, fontWeight: '700' },
  detailValue: { color: colors.text, fontSize: 13, lineHeight: 19 },
  empty: { color: colors.muted, textAlign: 'center', padding: 24, lineHeight: 20 },
  disclaimer: { color: colors.muted, fontSize: 11, lineHeight: 17, paddingTop: 8, paddingBottom: 18 }
}); }
