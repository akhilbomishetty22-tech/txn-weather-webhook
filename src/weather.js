// Fetches current weather from Open-Meteo (live) or the local mock service.
import { config } from './config.js';
import { AppError, fetchJson } from './http.js';

function validCoordinates(lat, lon) {
  return (
    typeof lat === 'number' && typeof lon === 'number' &&
    Number.isFinite(lat) && Number.isFinite(lon) &&
    lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180
  );
}

export async function getCurrentWeather(location, options = {}) {
  const mode = options.mode ?? config.weatherMode;
  const timeoutMs = options.timeoutMs ?? config.timeoutMs;
  const lat = location?.latitude;
  const lon = location?.longitude;

  if (!validCoordinates(lat, lon)) throw new AppError(400, 'invalid_coordinates');

  const params = new URLSearchParams({ latitude: String(lat), longitude: String(lon) });
  let url;
  if (mode === 'live') {
    params.set('current', 'temperature_2m,relative_humidity_2m,weather_code');
    params.set('timezone', 'auto');
    url = `${options.liveUrl ?? config.weatherLiveUrl}?${params}`;
  } else {
    url = `${options.mockUrl ?? config.weatherMockUrl}?${params}`;
  }

  let result;
  try {
    result = await fetchJson(url, { method: 'GET' }, timeoutMs);
  } catch (err) {
    if (err.code === 'timeout') throw new AppError(504, 'weather_timeout');
    throw new AppError(502, 'weather_unavailable');
  }

  const current = result.body?.current;
  if (
    !result.ok || !current ||
    typeof current.temperature_2m !== 'number' ||
    typeof current.relative_humidity_2m !== 'number' ||
    typeof current.weather_code !== 'number' ||
    typeof current.time !== 'string'
  ) {
    throw new AppError(502, 'weather_provider_error');
  }
  return current;
}
