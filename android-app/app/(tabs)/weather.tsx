import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import * as Location from 'expo-location';
import { readAppSetting, saveAppSetting, recordDiagnostic } from '../../src/garden/repository';
import { formatWeatherDate, formatWindDirection, loadWeatherForecast, searchWeatherPlaces, weatherDescription, weatherIcon, type WeatherForecast, type WeatherPlace } from '../../src/garden/weatherService';
import { useAppTheme } from '../../src/garden/theme';

const PLACE_KEY = 'weather_place_v1';
const CACHE_KEY = 'weather_forecast_cache_v1';
const CACHE_TTL_MS = 2 * 60 * 60 * 1000;
const label = (p: WeatherPlace) => [p.name, p.admin1, p.country].filter(Boolean).join(', ');
const temp = (n: number) => `${Math.round(n)}°`;

async function withTimeout<T>(promise: Promise<T>, milliseconds: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), milliseconds);
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export default function WeatherScreen() {
  const { colors, language, t } = useAppTheme();
  const [query, setQuery] = useState('');
  const [places, setPlaces] = useState<WeatherPlace[]>([]);
  const [place, setPlace] = useState<WeatherPlace | null>(null);
  const [forecast, setForecast] = useState<WeatherForecast | null>(null);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [offline, setOffline] = useState(false);
  const [updated, setUpdated] = useState('');
  const [ready, setReady] = useState(false);
  const [initialRefreshStarted, setInitialRefreshStarted] = useState(false);
  const requestId = useRef(0);
  const searchRequestId = useRef(0);

  useEffect(() => {
    let alive = true;
    Promise.all([readAppSetting(PLACE_KEY), readAppSetting(CACHE_KEY)]).then(([savedPlace, cached]) => {
      if (!alive) return;
      let storedPlace: WeatherPlace | null = null;
      if (savedPlace) {
        try {
          storedPlace = JSON.parse(savedPlace) as WeatherPlace;
          setPlace(storedPlace);
        } catch (e) { void recordDiagnostic('weather.place_cache', e); }
      }
      if (cached) {
        try {
          const saved = JSON.parse(cached) as WeatherForecast;
          const samePlace = !storedPlace || (
            saved?.place?.latitude === storedPlace.latitude &&
            saved?.place?.longitude === storedPlace.longitude
          );
          if (samePlace && saved?.place && saved?.current && saved?.hourly && saved?.daily) {
            const fetchedAtMs = Date.parse(saved.fetchedAt ?? '');
            const cacheAgeMs = Date.now() - fetchedAtMs;
            const cacheIsFresh = Number.isFinite(fetchedAtMs) &&
              cacheAgeMs >= 0 && cacheAgeMs < CACHE_TTL_MS;
            setForecast(saved);
            setUpdated(saved.fetchedAt ?? '');
            setOffline(!cacheIsFresh);
            if (cacheIsFresh) setInitialRefreshStarted(true);
            if (!storedPlace) setPlace(saved.place);
          }
        } catch (e) { void recordDiagnostic('weather.cache', e); }
      }
    }).catch(e => {
      setError('Не удалось прочитать сохранённые данные.');
      void recordDiagnostic('weather.init', e);
    }).finally(() => { if (alive) setReady(true); });
    return () => { alive = false; requestId.current += 1; };
  }, []);

  const refresh = useCallback(async (selected: WeatherPlace) => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setError('');
    try {
      const result = await loadWeatherForecast(selected);
      if (currentRequest !== requestId.current) return;
      setForecast(result);
      setPlace(selected);
      setUpdated(result.fetchedAt);
      setOffline(false);
      const persistence = await Promise.allSettled([
        saveAppSetting(PLACE_KEY, JSON.stringify(selected)),
        saveAppSetting(CACHE_KEY, JSON.stringify(result))
      ]);
      persistence.forEach((item, index) => {
        if (item.status === 'rejected') {
          void recordDiagnostic(index === 0 ? 'weather.save_place' : 'weather.save_cache', item.reason);
        }
      });
    } catch (e) {
      if (currentRequest !== requestId.current) return;
      setError(e instanceof Error ? e.message : 'Не удалось загрузить прогноз.');
      const hasMatchingCache = !!forecast &&
        forecast.place.latitude === selected.latitude &&
        forecast.place.longitude === selected.longitude;
      setOffline(hasMatchingCache);
      void recordDiagnostic('weather.refresh', e);
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, [forecast]);

  useEffect(() => {
    if (ready && place && !initialRefreshStarted) {
      setInitialRefreshStarted(true);
      void refresh(place);
    }
  }, [ready, place, initialRefreshStarted, refresh]);

  const search = async () => {
    if (query.trim().length < 2) {
      setError('Введите не менее двух букв названия.');
      return;
    }
    const currentSearch = ++searchRequestId.current;
    setSearching(true);
    setError('');
    try {
      const found = await searchWeatherPlaces(query);
      if (currentSearch !== searchRequestId.current) return;
      setPlaces(found);
      if (!found.length) setError('Населённый пункт не найден. Попробуйте другое написание.');
    } catch (e) {
      if (currentSearch !== searchRequestId.current) return;
      setError(e instanceof Error ? e.message : 'Не удалось выполнить поиск.');
      void recordDiagnostic('weather.search', e);
    } finally {
      if (currentSearch === searchRequestId.current) setSearching(false);
    }
  };

  const choose = async (selected: WeatherPlace) => {
    setPlaces([]);
    setQuery('');
    const samePlace = forecast?.place.latitude === selected.latitude &&
      forecast?.place.longitude === selected.longitude;
    if (!samePlace) {
      setForecast(null);
      setUpdated('');
      setOffline(false);
    }
    setPlace(selected);
    setInitialRefreshStarted(true);
    await refresh(selected);
  };

  const useGps = async () => {
    setLocating(true);
    setError('');
    try {
      let permission = await Location.getForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        permission = await Location.requestForegroundPermissionsAsync();
      }
      if (permission.status !== 'granted') {
        throw new Error('Доступ к геопозиции не разрешён. Можно выбрать населённый пункт вручную.');
      }
      const position = await withTimeout(
        Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
          mayShowUserSettingsDialog: true
        }),
        15_000,
        'Не удалось определить местоположение за 15 секунд. Проверьте геолокацию устройства и попробуйте ещё раз.'
      );
      let locality: Location.LocationGeocodedAddress | null = null;
      try {
        const addresses = await withTimeout(
          Location.reverseGeocodeAsync({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude
          }),
          8_000,
          'Не удалось определить название населённого пункта.'
        );
        locality = addresses[0] ?? null;
      } catch (e) { void recordDiagnostic('weather.reverse_geocode', e); }
      const selected: WeatherPlace = {
        id: -1,
        name: locality?.city || locality?.district || locality?.subregion || locality?.name || 'Моё местоположение',
        admin1: locality?.region || undefined,
        country: locality?.country || undefined,
        latitude: position.coords.latitude,
        longitude: position.coords.longitude
      };
      const samePlace = forecast?.place.latitude === selected.latitude &&
        forecast?.place.longitude === selected.longitude;
      if (!samePlace) {
        setForecast(null);
        setUpdated('');
        setOffline(false);
      }
      setPlace(selected);
      setPlaces([]);
      setQuery('');
      setInitialRefreshStarted(true);
      await refresh(selected);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось определить местоположение.');
      void recordDiagnostic('weather.gps', e);
    } finally { setLocating(false); }
  };

  const hours = useMemo(() => {
    if (!forecast) return [];
    const foundIndex = forecast.hourly.time.findIndex(value => value >= forecast.current.time);
    const start = Math.max(0, foundIndex);
    return forecast.hourly.time.slice(start, start + 24).map((time, i) => ({ time, i: start + i }));
  }, [forecast]);

  return <View style={[s.page, { backgroundColor: colors.background }]}>
    <Stack.Screen options={{ title: t('weather'), headerShown: true, headerTintColor: colors.text, headerStyle: { backgroundColor: colors.surface }, headerTitleStyle: { color: colors.text } }} />
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <View style={s.intro}>
        <Text style={[s.subtitle, { color: colors.textSecondary }]}>Погода рядом с вашим огородом</Text>
        <Text style={[s.small, { color: colors.muted }]}>Текущие условия, давление и прогноз на неделю</Text>
      </View>

      <View style={[s.locationCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={s.locationHeader}>
          <View style={{ flex: 1 }}>
            <Text style={[s.sectionLabel, { color: colors.textSecondary }]}>МЕСТО ПРОГНОЗА</Text>
            <Text style={[s.locationName, { color: colors.text }]}>{place ? label(place) : 'Место ещё не выбрано'}</Text>
          </View>
          <Text style={s.pin}>⌖</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Определить местоположение по GPS" onPress={() => void useGps()} disabled={locating || loading} style={[s.gpsButton, { backgroundColor: colors.primary, opacity: locating || loading ? 0.65 : 1 }]}>
          {locating ? <ActivityIndicator color={colors.primaryText} /> : <Text style={[s.gpsText, { color: colors.primaryText }]}>⌖  Определить по GPS</Text>}
        </Pressable>
        <View style={s.searchRow}>
          <TextInput accessibilityLabel="Поиск населённого пункта для прогноза погоды" value={query} onChangeText={setQuery} onSubmitEditing={() => void search()} returnKeyType="search" placeholder="Город или посёлок вручную" placeholderTextColor={colors.muted} style={[s.input, { color: colors.text, backgroundColor: colors.input, borderColor: colors.inputBorder }]} />
          <Pressable accessibilityRole="button" accessibilityLabel="Найти населённый пункт" onPress={() => void search()} disabled={searching} style={[s.searchButton, { backgroundColor: colors.subtle }]}>
            {searching ? <ActivityIndicator color={colors.accent} /> : <Text style={{ color: colors.accent, fontWeight: '800' }}>Найти</Text>}
          </Pressable>
        </View>
        {places.map(p => <Pressable key={String(p.id) + p.latitude} accessibilityRole="button" accessibilityLabel={`Выбрать ${label(p)}`} onPress={() => void choose(p)} style={[s.option, { borderTopColor: colors.border }]}>
          <Text style={[s.optionText, { color: colors.text }]}>{label(p)}</Text>
          <Text style={{ color: colors.accent, fontWeight: '800' }}>Выбрать</Text>
        </Pressable>)}
      </View>

      {error ? <View style={[s.messageCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={{ color: colors.danger, fontSize: 12, lineHeight: 18 }}>{error}</Text>
        {offline ? <Text style={[s.hint, { color: colors.textSecondary }]}>Показан последний сохранённый прогноз.</Text> : null}
      </View> : null}

      {loading && !forecast ? <ActivityIndicator color={colors.primary} size="large" style={{ marginTop: 24 }} /> : null}

      {forecast ? <>
        <View style={[s.hero, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={s.heroTop}>
            <View style={{ flex: 1 }}>
              <Text style={[s.heroLocation, { color: colors.textSecondary }]}>{label(forecast.place)}</Text>
              <Text style={[s.condition, { color: colors.text }]}>{weatherDescription(forecast.current.weather_code, forecast.current.is_day === 1)}</Text>
            </View>
            <Text style={s.weatherIcon}>{weatherIcon(forecast.current.weather_code, forecast.current.is_day === 1)}</Text>
          </View>
          <View style={s.temperatureRow}>
            <Text style={[s.temperature, { color: colors.text }]}>{temp(forecast.current.temperature_2m)}</Text>
            <View style={s.feelsBlock}>
              <Text style={[s.hint, { color: colors.textSecondary }]}>Ощущается как</Text>
              <Text style={[s.feels, { color: colors.text }]}>{temp(forecast.current.apparent_temperature)}</Text>
            </View>
          </View>
          <View style={[s.metricsGrid, { borderTopColor: colors.border }]}>
            <Metric icon="💧" label="Влажность" value={`${Math.round(forecast.current.relative_humidity_2m)}%`} colors={colors} />
            <Metric icon="◉" label="Атмосферное давление" value={Number.isFinite(forecast.current.pressure_msl) ? `${Math.round(forecast.current.pressure_msl!)} гПа` : "—"} colors={colors} />
            <Metric icon="🌧️" label="Осадки" value={`${forecast.current.precipitation} мм`} colors={colors} />
            <Metric icon="💨" label="Ветер" value={`${Math.round(forecast.current.wind_speed_10m)} км/ч ${formatWindDirection(forecast.current.wind_direction_10m)}`} colors={colors} />
          </View>
          <View style={s.updateRow}>
            <Text style={[s.small, { color: colors.muted }]}>{offline ? 'Офлайн · сохранённые данные' : 'Обновлено'}{updated ? ` · ${formatWeatherDate(updated, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Обновить прогноз погоды" onPress={() => place && void refresh(place)} disabled={loading} style={[s.refreshButton, { backgroundColor: colors.subtle }]}>
              {loading ? <ActivityIndicator color={colors.accent} size="small" /> : <Text style={{ color: colors.accent, fontWeight: '800' }}>↻ Обновить</Text>}
            </Pressable>
          </View>
        </View>

        <View style={[s.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[s.heading, { color: colors.text }]}>Ближайшие 24 часа</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.hours}>
            {hours.map(({ time, i }) => <View key={time} style={[s.hour, { backgroundColor: colors.surfaceAlt }]}>
              <Text style={[s.small, { color: colors.textSecondary }]}>{time.slice(11, 16)}</Text>
              <Text style={s.hourIcon}>{weatherIcon(forecast.hourly.weather_code[i])}</Text>
              <Text style={{ color: colors.text, fontWeight: '800' }}>{temp(forecast.hourly.temperature_2m[i])}</Text>
              <Text style={{ color: colors.accent, fontSize: 10 }}>{forecast.hourly.precipitation_probability[i]}%</Text>
              <Text style={[s.small, { color: colors.muted }]}>{Math.round(forecast.hourly.wind_speed_10m[i])} км/ч</Text>
            </View>)}
          </ScrollView>
          <Text style={[s.small, { color: colors.muted }]}>Вероятность осадков · скорость ветра</Text>
        </View>

        <View style={[s.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[s.heading, { color: colors.text }]}>Прогноз на 7 дней</Text>
          {forecast.daily.time.map((day, i) => <View key={day} style={[s.day, { borderTopColor: colors.border }]}>
            <View style={{ flex: 1.3 }}>
              <Text style={[s.dayName, { color: colors.text }]}>{i === 0 ? 'Сегодня' : formatWeatherDate(day, { weekday: 'short' })}</Text>
              <Text style={[s.small, { color: colors.muted }]}>{formatWeatherDate(day, { day: 'numeric', month: 'short' })}</Text>
            </View>
            <Text style={s.dayIcon}>{weatherIcon(forecast.daily.weather_code[i])}</Text>
            <Text style={[s.dayName, { color: colors.text }]}>{temp(forecast.daily.temperature_2m_max[i])}</Text>
            <Text style={{ color: colors.textSecondary }}>{temp(forecast.daily.temperature_2m_min[i])}</Text>
            <View style={{ width: 48, alignItems: 'flex-end' }}>
              <Text style={{ color: colors.accent, fontWeight: '800', fontSize: 12 }}>{forecast.daily.precipitation_probability_max[i]}%</Text>
              <Text style={[s.small, { color: colors.muted }]}>{forecast.daily.precipitation_sum[i]} мм</Text>
            </View>
          </View>)}
          <Text style={[s.small, { color: colors.muted }]}>Вероятность и количество осадков за день.</Text>
        </View>

        <View style={[s.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[s.heading, { color: colors.text }]}>Солнце и условия</Text>
          <View style={s.metricsGrid}>
            <Metric icon="🌅" label="Восход" value={forecast.daily.sunrise[0]?.slice(11, 16) ?? '—'} colors={colors} />
            <Metric icon="🌇" label="Закат" value={forecast.daily.sunset[0]?.slice(11, 16) ?? '—'} colors={colors} />
            <Metric icon="☀️" label="УФ-индекс" value={String(Math.round(forecast.daily.uv_index_max[0] ?? 0))} colors={colors} />
          </View>
          <Text style={[s.hint, { color: colors.textSecondary }]}>Показатели рассчитаны для выбранных координат; условия на самом участке могут немного отличаться.</Text>
        </View>
      </> : !loading && !place ? <View style={[s.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Text style={s.emptyIcon}>🌦️</Text>
        <Text style={[s.heading, { color: colors.text }]}>Добавьте место для прогноза</Text>
        <Text style={[s.hint, { color: colors.textSecondary }]}>Определите местоположение по GPS или найдите населённый пункт вручную. Выбор сохранится на телефоне.</Text>
      </View> : null}

      <Text style={[s.small, { color: colors.muted, textAlign: 'center' }]}>Данные Open-Meteo. Геопозиция запрашивается только по нажатию кнопки и используется для получения прогноза.</Text>
    </ScrollView>
  </View>;
}

function Metric({ icon, label, value, colors }: { icon: string; label: string; value: string; colors: { text: string; textSecondary: string; surfaceAlt: string; border: string } }) {
  return <View style={[s.metric, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
    <Text style={s.metricIcon}>{icon}</Text>
    <Text style={{ color: colors.text, fontWeight: '800', fontSize: 14 }}>{value}</Text>
    <Text style={{ color: colors.textSecondary, fontSize: 10 }}>{label}</Text>
  </View>;
}

const s = StyleSheet.create({
  page: { flex: 1 },
  content: { padding: 16, paddingBottom: 34, gap: 13 },
  intro: { gap: 3, paddingHorizontal: 2 },
  subtitle: { fontSize: 15, fontWeight: '800' },
  small: { fontSize: 10, lineHeight: 15 },
  locationCard: { borderWidth: 1, borderRadius: 18, padding: 15, gap: 12 },
  locationHeader: { flexDirection: 'row', alignItems: 'center' },
  sectionLabel: { fontSize: 9, fontWeight: '900', letterSpacing: 1.1 },
  locationName: { fontSize: 15, fontWeight: '800', marginTop: 3 },
  pin: { fontSize: 28, opacity: 0.8 },
  gpsButton: { borderRadius: 12, paddingVertical: 13, alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  gpsText: { fontSize: 13, fontWeight: '900' },
  searchRow: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, minWidth: 0, minHeight: 46, borderWidth: 1, borderRadius: 11, paddingHorizontal: 11, paddingVertical: 11, fontSize: 13 },
  searchButton: { minWidth: 72, minHeight: 46, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  option: { borderTopWidth: 1, paddingTop: 10, minHeight: 46, flexDirection: 'row', gap: 8, justifyContent: 'space-between', alignItems: 'center' },
  optionText: { flex: 1, fontSize: 12, lineHeight: 18 },
  messageCard: { borderWidth: 1, borderRadius: 13, padding: 12, gap: 5 },
  hero: { borderWidth: 1, borderRadius: 20, padding: 16, gap: 8 },
  heroTop: { flexDirection: 'row', alignItems: 'center' },
  heroLocation: { fontSize: 11, fontWeight: '700' },
  condition: { fontSize: 18, fontWeight: '900', marginTop: 3 },
  weatherIcon: { fontSize: 44 },
  temperatureRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  temperature: { fontSize: 64, fontWeight: '300', letterSpacing: -3 },
  feelsBlock: { gap: 2 },
  feels: { fontSize: 18, fontWeight: '800' },
  hint: { fontSize: 12, lineHeight: 18 },
  metricsGrid: { borderTopWidth: 1, borderColor: 'transparent', marginTop: 8, paddingTop: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metric: { width: '47%', minHeight: 82, borderRadius: 13, borderWidth: 1, padding: 10, gap: 3 },
  metricIcon: { fontSize: 15 },
  updateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 4 },
  refreshButton: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, minHeight: 44, justifyContent: 'center' },
  card: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 10 },
  heading: { fontSize: 16, fontWeight: '800' },
  hours: { gap: 8, paddingVertical: 3 },
  hour: { minWidth: 57, alignItems: 'center', gap: 6, paddingVertical: 9, paddingHorizontal: 5, borderRadius: 11 },
  hourIcon: { fontSize: 20 },
  day: { borderTopWidth: 1, paddingTop: 10, flexDirection: 'row', alignItems: 'center', gap: 7 },
  dayName: { fontSize: 12, fontWeight: '800', textTransform: 'capitalize' },
  dayIcon: { width: 28, textAlign: 'center', fontSize: 21 },
  emptyIcon: { fontSize: 36, textAlign: 'center' }
});
