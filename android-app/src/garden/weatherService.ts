export type WeatherPlace = {
  id: number;
  name: string;
  admin1?: string;
  country?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
};

export type WeatherCurrent = {
  time: string;
  temperature_2m: number;
  relative_humidity_2m: number;
  apparent_temperature: number;
  is_day: number;
  precipitation: number;
  weather_code: number;
  wind_speed_10m: number;
  wind_direction_10m: number;
};

export type WeatherHourly = {
  time: string[];
  temperature_2m: number[];
  precipitation_probability: number[];
  precipitation: number[];
  weather_code: number[];
  wind_speed_10m: number[];
};

export type WeatherDaily = {
  time: string[];
  weather_code: number[];
  temperature_2m_max: number[];
  temperature_2m_min: number[];
  precipitation_probability_max: number[];
  precipitation_sum: number[];
  sunrise: string[];
  sunset: string[];
  uv_index_max: number[];
};

export type WeatherForecast = {
  place: WeatherPlace;
  fetchedAt: string;
  current: WeatherCurrent;
  hourly: WeatherHourly;
  daily: WeatherDaily;
};

type GeocodingResponse = { results?: Array<WeatherPlace> };
type ForecastResponse = {
  current?: WeatherCurrent;
  hourly?: WeatherHourly;
  daily?: WeatherDaily;
  error?: boolean;
  reason?: string;
};

const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';

async function requestWeather(url: string, operation: string): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (response.ok) return response;
      let reason = '';
      try {
        const body = await response.clone().json() as { reason?: unknown; message?: unknown };
        const detail = body.reason ?? body.message;
        if (typeof detail === 'string') reason = ': ' + detail.slice(0, 180);
      } catch { /* Response body is optional diagnostic context. */ }
      const error = new Error(operation + ' (HTTP ' + response.status + ')' + reason);
      Object.assign(error, {
        statusCode: response.status,
        endpoint: url.startsWith(GEOCODING_URL) ? 'geocoding-api.open-meteo.com' : 'api.open-meteo.com'
      });
      if (response.status !== 429 && response.status < 500) throw error;
      lastError = error;
    } catch (error) {
      const status = (error as { statusCode?: number })?.statusCode;
      if (status !== undefined && status !== 429 && status < 500) throw error;
      lastError = error;
      if (controller.signal.aborted) {
        lastError = new Error(operation + ': истекло время ожидания ответа от сервиса погоды.');
      }
    } finally {
      clearTimeout(timeout);
    }
    if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 700 * attempt));
  }
  throw lastError instanceof Error ? lastError : new Error(operation + ': сервис погоды недоступен.');
}

export async function searchWeatherPlaces(query: string): Promise<WeatherPlace[]> {
  const name = query.trim();
  if (name.length < 2) return [];
  const params = new URLSearchParams({ name, count: '8', language: 'ru', format: 'json' });
  const response = await fetch(`${GEOCODING_URL}?${params.toString()}`);
  if (!response.ok) throw new Error(`Не удалось найти населённый пункт (ошибка ${response.status}).`);
  const data = await response.json() as GeocodingResponse;
  return (data.results ?? []).filter(place =>
    Number.isFinite(place.latitude) && Number.isFinite(place.longitude) && !!place.name
  );
}

export async function loadWeatherForecast(place: WeatherPlace): Promise<WeatherForecast> {
  const params = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m,wind_direction_10m',
    hourly: 'temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,sunrise,sunset,uv_index_max',
    forecast_days: '7',
    timezone: 'auto'
  });
  const response = await fetch(`${FORECAST_URL}?${params.toString()}`);
  if (!response.ok) throw new Error(`Не удалось загрузить прогноз погоды (ошибка ${response.status}).`);
  const data = await response.json() as ForecastResponse;
  if (data.error || !data.current || !data.hourly || !data.daily) {
    throw new Error(data.reason || 'Сервис погоды вернул неполные данные.');
  }
  return { place, fetchedAt: new Date().toISOString(), current: data.current, hourly: data.hourly, daily: data.daily };
}

export function weatherDescription(code: number, isDay = true): string {
  if (code === 0) return isDay ? 'Ясно' : 'Ясная ночь';
  if (code === 1) return 'Преимущественно ясно';
  if (code === 2) return 'Переменная облачность';
  if (code === 3) return 'Пасмурно';
  if (code === 45 || code === 48) return 'Туман';
  if ([51, 53, 55].includes(code)) return 'Морось';
  if ([56, 57].includes(code)) return 'Ледяная морось';
  if ([61, 63, 65].includes(code)) return 'Дождь';
  if ([66, 67].includes(code)) return 'Ледяной дождь';
  if ([71, 73, 75, 77].includes(code)) return 'Снег';
  if ([80, 81, 82].includes(code)) return 'Ливень';
  if ([85, 86].includes(code)) return 'Снегопад';
  if (code === 95) return 'Гроза';
  if (code === 96 || code === 99) return 'Гроза с градом';
  return 'Условия уточняются';
}

export function weatherIcon(code: number, isDay = true): string {
  if (code === 0) return isDay ? '☀️' : '🌙';
  if (code === 1 || code === 2) return isDay ? '🌤️' : '☁️';
  if (code === 3 || code === 45 || code === 48) return '☁️';
  if ([51,53,55,56,57,61,63,65,66,67,80,81,82].includes(code)) return '🌧️';
  if ([71,73,75,77,85,86].includes(code)) return '🌨️';
  if ([95,96,99].includes(code)) return '⛈️';
  return '🌡️';
}

export function formatWeatherDate(value: string, options: Intl.DateTimeFormatOptions = {}): string {
  const date = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('ru-RU', options).format(date);
}

export function formatWindDirection(degrees: number): string {
  const directions = ['С','СВ','В','ЮВ','Ю','ЮЗ','З','СЗ'];
  return directions[Math.round(degrees / 45) % 8] ?? '—';
}
