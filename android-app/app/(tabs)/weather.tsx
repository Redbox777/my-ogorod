import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { readAppSetting, saveAppSetting, recordDiagnostic } from '../../src/garden/repository';
import { formatWeatherDate, formatWindDirection, loadWeatherForecast, searchWeatherPlaces, weatherDescription, weatherIcon, type WeatherForecast, type WeatherPlace } from '../../src/garden/weatherService';
import { useAppTheme } from '../../src/garden/theme';

const PLACE_KEY = 'weather_place_v1';
const CACHE_KEY = 'weather_forecast_cache_v1';
const label = (p: WeatherPlace) => [p.name, p.admin1, p.country].filter(Boolean).join(', ');
const temp = (n: number) => `${Math.round(n)}°`;

export default function WeatherScreen() {
  const { colors, language, t } = useAppTheme();
  const [query, setQuery] = useState('');
  const [places, setPlaces] = useState<WeatherPlace[]>([]);
  const [place, setPlace] = useState<WeatherPlace | null>(null);
  const [forecast, setForecast] = useState<WeatherForecast | null>(null);
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  const [updated, setUpdated] = useState('');
  const [ready, setReady] = useState(false);
  const [initialRefreshStarted, setInitialRefreshStarted] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.all([readAppSetting(PLACE_KEY), readAppSetting(CACHE_KEY)]).then(([p, c]) => {
      if (!alive) return;
      if (p) { try { setPlace(JSON.parse(p) as WeatherPlace); } catch (e) { void recordDiagnostic('weather.place_cache', e); } }
      if (c) { try {
        const saved = JSON.parse(c) as WeatherForecast;
        if (saved?.place && saved?.current && saved?.hourly && saved?.daily) {
          setForecast(saved); setUpdated(saved.fetchedAt); setOffline(true);
        }
      } catch (e) { void recordDiagnostic('weather.cache', e); } }
    }).catch(e => { setError('Не удалось прочитать сохранённые данные.'); void recordDiagnostic('weather.init', e); }).finally(() => setReady(true));
    return () => { alive = false; };
  }, []);

  const refresh = useCallback(async (selected: WeatherPlace) => {
    setLoading(true); setError('');
    try {
      const result = await loadWeatherForecast(selected);
      setForecast(result); setPlace(selected); setUpdated(result.fetchedAt); setOffline(false);
      await Promise.all([saveAppSetting(PLACE_KEY, JSON.stringify(selected)), saveAppSetting(CACHE_KEY, JSON.stringify(result))]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось загрузить прогноз.');
      setOffline(!!forecast && forecast.place.latitude === selected.latitude && forecast.place.longitude === selected.longitude); void recordDiagnostic('weather.refresh', e);
    } finally { setLoading(false); }
  }, [forecast]);

  useEffect(() => {
    if (ready && place && !initialRefreshStarted && !loading) {
      setInitialRefreshStarted(true);
      void refresh(place);
    }
  }, [ready, place, initialRefreshStarted, loading, refresh]);

  const search = async () => {
    if (query.trim().length < 2) { setError('Введите не менее двух букв названия.'); return; }
    setSearching(true); setError('');
    try {
      const found = await searchWeatherPlaces(query);
      setPlaces(found);
      if (!found.length) setError('Населённый пункт не найден. Попробуйте другое написание.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Не удалось выполнить поиск.'); void recordDiagnostic('weather.search', e); }
    finally { setSearching(false); }
  };

  const choose = async (selected: WeatherPlace) => {
    setPlaces([]); setQuery(''); setForecast(null); setPlace(selected); setOffline(false); setInitialRefreshStarted(true);
    await saveAppSetting(PLACE_KEY, JSON.stringify(selected)).catch(e => void recordDiagnostic('weather.save_place', e));
    await refresh(selected);
  };

  const hours = useMemo(() => {
    if (!forecast) return [];
    const start = Math.max(0, forecast.hourly.time.findIndex(t => t >= forecast.current.time));
    return forecast.hourly.time.slice(start, start + 24).map((time, i) => ({ time, i: start + i }));
  }, [forecast]);

  return <View style={[s.page, { backgroundColor: colors.background }]}>
    <Stack.Screen options={{ title: t('weather'), headerShown: true, headerTintColor: colors.text, headerStyle: { backgroundColor: colors.surface }, headerTitleStyle: { color: colors.text } }} />
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Text style={[s.subtitle, { color: colors.textSecondary }]}>{language === 'ru' ? 'Прогноз для места, где находится ваш огород.' : 'Forecast for the place where your garden is located.'}</Text>
      <View style={[s.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={[s.heading, { color: colors.text }]}>{language === 'ru' ? 'Место прогноза' : 'Forecast location'}</Text>
        {place ? <Text style={[s.place, { color: colors.text }]}>{label(place)}</Text> : <Text style={[s.hint, { color: colors.textSecondary }]}>{language === 'ru' ? 'Выберите ближайший город или посёлок. GPS-доступ не требуется.' : 'Choose a nearby town or city. GPS access is not required.'}</Text>}
        <View style={s.searchRow}>
          <TextInput value={query} onChangeText={setQuery} onSubmitEditing={search} returnKeyType="search" placeholder={language === "ru" ? "Например, Орёл или Нарышкино" : "For example, London or Amsterdam"} placeholderTextColor={colors.muted} style={[s.input, { color: colors.text, backgroundColor: colors.input, borderColor: colors.inputBorder }]} />
          <Pressable onPress={search} disabled={searching} style={[s.button, { backgroundColor: colors.primary }]}>{searching ? <ActivityIndicator color={colors.primaryText} /> : <Text style={{ color: colors.primaryText, fontWeight: '800' }}>{language === 'ru' ? 'Найти' : 'Search'}</Text>}</Pressable>
        </View>
        {places.map(p => <Pressable key={String(p.id) + p.latitude} onPress={() => void choose(p)} style={[s.option, { borderTopColor: colors.border }]}><Text style={[s.optionText, { color: colors.text }]}>{label(p)}</Text><Text style={{ color: colors.accent, fontWeight: '800' }}>Выбрать</Text></Pressable>)}
      </View>
      {error ? <View style={[s.card, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={{ color: colors.danger, fontSize: 12 }}>{error}</Text>{offline && <Text style={[s.hint, { color: colors.textSecondary }]}>Показан последний сохранённый прогноз. Проверьте интернет и обновите данные.</Text>}</View> : null}
      {loading && !forecast ? <ActivityIndicator color={colors.primary} size="large" style={{ marginTop: 28 }} /> : null}
      {forecast ? <>
        <View style={[s.current, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={s.top}><View style={{ flex: 1 }}><Text style={[s.hint, { color: colors.textSecondary }]}>{label(forecast.place)}</Text><Text style={[s.weather, { color: colors.text }]}>{weatherDescription(forecast.current.weather_code, forecast.current.is_day === 1)}</Text></View><Text style={s.emoji}>{weatherIcon(forecast.current.weather_code, forecast.current.is_day === 1)}</Text></View>
          <Text style={[s.bigTemp, { color: colors.text }]}>{temp(forecast.current.temperature_2m)}</Text>
          <Text style={[s.hint, { color: colors.textSecondary }]}>Ощущается как {temp(forecast.current.apparent_temperature)}</Text>
          <View style={[s.metrics, { borderTopColor: colors.border }]}>
            <Metric label="Влажность" value={forecast.current.relative_humidity_2m + '%'} colors={colors} />
            <Metric label="Осадки" value={forecast.current.precipitation + ' мм'} colors={colors} />
            <Metric label="Ветер" value={Math.round(forecast.current.wind_speed_10m) + ' км/ч ' + formatWindDirection(forecast.current.wind_direction_10m)} colors={colors} />
          </View>
          <Text style={[s.small, { color: colors.muted }]}>{offline ? 'Сохранённый прогноз' : 'Обновлено'} · {updated ? formatWeatherDate(updated, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''}</Text>
          <Pressable onPress={() => place && void refresh(place)} disabled={loading} style={[s.refresh, { backgroundColor: colors.subtle }]}>{loading ? <ActivityIndicator color={colors.accent} /> : <Text style={{ color: colors.accent, fontWeight: '800' }}>↻  Обновить прогноз</Text>}</Pressable>
        </View>
        <View style={[s.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[s.heading, { color: colors.text }]}>{language === 'ru' ? 'Ближайшие 24 часа' : 'Next 24 hours'}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.hours}>
            {hours.map(({ time, i }) => <View key={time} style={s.hour}><Text style={[s.small, { color: colors.textSecondary }]}>{time.slice(11, 16)}</Text><Text style={s.hourIcon}>{weatherIcon(forecast.hourly.weather_code[i])}</Text><Text style={{ color: colors.text, fontWeight: '800' }}>{temp(forecast.hourly.temperature_2m[i])}</Text><Text style={{ color: colors.accent, fontSize: 10 }}>{forecast.hourly.precipitation_probability[i]}%</Text><Text style={[s.small, { color: colors.muted }]}>{Math.round(forecast.hourly.wind_speed_10m[i])} км/ч</Text></View>)}
          </ScrollView>
          <Text style={[s.small, { color: colors.muted }]}>Вероятность осадков · скорость ветра</Text>
        </View>
        <View style={[s.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[s.heading, { color: colors.text }]}>{language === 'ru' ? 'Прогноз на 7 дней' : '7-day forecast'}</Text>
          {forecast.daily.time.map((day, i) => <View key={day} style={[s.day, { borderTopColor: colors.border }]}>
            <View style={{ flex: 1.3 }}><Text style={[s.dayName, { color: colors.text }]}>{i === 0 ? 'Сегодня' : formatWeatherDate(day, { weekday: 'short' })}</Text><Text style={[s.small, { color: colors.muted }]}>{formatWeatherDate(day, { day: 'numeric', month: 'short' })}</Text></View>
            <Text style={s.dayIcon}>{weatherIcon(forecast.daily.weather_code[i])}</Text>
            <Text style={[s.dayName, { color: colors.text }]}>{temp(forecast.daily.temperature_2m_max[i])}</Text><Text style={{ color: colors.textSecondary }}>{temp(forecast.daily.temperature_2m_min[i])}</Text>
            <View style={{ width: 48, alignItems: 'flex-end' }}><Text style={{ color: colors.accent, fontWeight: '800', fontSize: 12 }}>{forecast.daily.precipitation_probability_max[i]}%</Text><Text style={[s.small, { color: colors.muted }]}>{forecast.daily.precipitation_sum[i]} мм</Text></View>
          </View>)}
          <Text style={[s.small, { color: colors.muted }]}>Вероятность и количество осадков за день.</Text>
        </View>
        <View style={[s.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[s.heading, { color: colors.text }]}>{language === 'ru' ? 'Солнце и условия' : 'Sun and conditions'}</Text>
          <View style={s.metrics}>
            <Metric label="Восход" value={forecast.daily.sunrise[0]?.slice(11, 16) ?? '—'} colors={colors} />
            <Metric label="Закат" value={forecast.daily.sunset[0]?.slice(11, 16) ?? '—'} colors={colors} />
            <Metric label="УФ-индекс" value={String(Math.round(forecast.daily.uv_index_max[0] ?? 0))} colors={colors} />
          </View>
          <Text style={[s.hint, { color: colors.textSecondary }]}>Условия непосредственно на участке могут отличаться от прогноза.</Text>
        </View>
      </> : !loading && !place ? <View style={[s.card, { backgroundColor: colors.surface, borderColor: colors.border }]}><Text style={s.emptyIcon}>🌦️</Text><Text style={[s.heading, { color: colors.text }]}>{language === 'ru' ? 'Добавьте место для прогноза' : 'Add a forecast location'}</Text><Text style={[s.hint, { color: colors.textSecondary }]}>{language === 'ru' ? 'Найдите город или посёлок рядом с огородом. Выбор сохранится на телефоне.' : 'Search for a town or city near your garden. Your choice will be saved on this device.'}</Text></View> : null}
      <Text style={[s.small, { color: colors.muted, textAlign: 'center' }]}>Данные Open-Meteo. Для поиска и обновления нужен интернет; последний прогноз сохраняется для просмотра офлайн.</Text>
    </ScrollView>
  </View>;
}

function Metric({ label, value, colors }: { label: string; value: string; colors: { text: string; textSecondary: string } }) {
  return <View style={{ flex: 1, gap: 4 }}><Text style={{ color: colors.text, fontWeight: '800', fontSize: 14 }}>{value}</Text><Text style={{ color: colors.textSecondary, fontSize: 10 }}>{label}</Text></View>;
}

const s = StyleSheet.create({
  page: { flex: 1 }, content: { padding: 16, paddingBottom: 34, gap: 12 }, subtitle: { fontSize: 13, lineHeight: 19 },
  card: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 10 }, heading: { fontSize: 16, fontWeight: '800' }, place: { fontSize: 13, fontWeight: '700' }, hint: { fontSize: 12, lineHeight: 18 },
  searchRow: { flexDirection: 'row', gap: 8 }, input: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: 11, paddingHorizontal: 10, paddingVertical: 10, fontSize: 12 }, button: { minWidth: 64, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  option: { borderTopWidth: 1, paddingTop: 10, flexDirection: 'row', gap: 8, justifyContent: 'space-between' }, optionText: { flex: 1, fontSize: 12, lineHeight: 18 },
  current: { borderWidth: 1, borderRadius: 18, padding: 17, gap: 4 }, top: { flexDirection: 'row', alignItems: 'center' }, weather: { fontSize: 18, fontWeight: '800' }, emoji: { fontSize: 42 }, bigTemp: { fontSize: 58, fontWeight: '300', letterSpacing: -2 }, metrics: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, borderTopWidth: 1, marginTop: 12, paddingTop: 12 }, small: { fontSize: 10, lineHeight: 15 }, refresh: { alignSelf: 'flex-start', borderRadius: 10, paddingHorizontal: 13, paddingVertical: 9, marginTop: 6 },
  hours: { gap: 15, paddingVertical: 3 }, hour: { minWidth: 48, alignItems: 'center', gap: 6 }, hourIcon: { fontSize: 20 },
  day: { borderTopWidth: 1, paddingTop: 10, flexDirection: 'row', alignItems: 'center', gap: 7 }, dayName: { fontSize: 12, fontWeight: '800', textTransform: 'capitalize' }, dayIcon: { width: 28, textAlign: 'center', fontSize: 21 }, emptyIcon: { fontSize: 36, textAlign: 'center' }
});
