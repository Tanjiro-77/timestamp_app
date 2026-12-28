import { useEffect, useRef, useState } from 'react';

export interface WeatherData {
  tempC: number | null;
  label: string | null;
}

function wmoCodeToLabel(code: number): string {
  if (code === 0) return 'CLEAR';
  if (code <= 2) return 'PARTLY CLOUDY';
  if (code === 3) return 'OVERCAST';
  if (code === 45 || code === 48) return 'FOG';
  if (code >= 51 && code <= 57) return 'DRIZZLE';
  if (code >= 61 && code <= 67) return 'RAIN';
  if (code >= 71 && code <= 77) return 'SNOW';
  if (code >= 80 && code <= 82) return 'SHOWERS';
  if (code >= 95) return 'STORM';
  return 'CLOUDY';
}

/**
 * Fetches real live local weather from Open-Meteo (100% free, zero API key).
 * Throttled to refresh only every 10 minutes or after moving >2 km.
 */
export function useWeather(
  enabled: boolean,
  latitude: number | null,
  longitude: number | null
): WeatherData {
  const [data, setData] = useState<WeatherData>({ tempC: null, label: null });
  const lastFetchRef = useRef<{ lat: number; lon: number; at: number } | null>(null);

  useEffect(() => {
    if (!enabled || latitude === null || longitude === null) return;

    const now = Date.now();
    if (lastFetchRef.current) {
      const moved =
        Math.abs(lastFetchRef.current.lat - latitude) +
        Math.abs(lastFetchRef.current.lon - longitude);
      const age = now - lastFetchRef.current.at;
      if (moved < 0.02 && age < 600000) return;
    }

    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);

    const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitude.toFixed(4)}&longitude=${longitude.toFixed(4)}&current=temperature_2m,weather_code`;

    fetch(url, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { current?: { temperature_2m?: number; weather_code?: number } } | null) => {
        if (cancelled || !json?.current) return;
        const tempC =
          typeof json.current.temperature_2m === 'number'
            ? json.current.temperature_2m
            : null;
        const code =
          typeof json.current.weather_code === 'number'
            ? json.current.weather_code
            : null;
        if (tempC !== null) {
          lastFetchRef.current = { lat: latitude, lon: longitude, at: Date.now() };
          setData({
            tempC,
            label: code !== null ? wmoCodeToLabel(code) : null,
          });
        }
      })
      .catch(() => {
        // Offline or unreachable — keep previous value or stay empty
      })
      .finally(() => {
        clearTimeout(timer);
      });

    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, [enabled, latitude, longitude]);

  return data;
}

export function formatWeather(
  tempC: number | null,
  label: string | null,
  unit: 'c' | 'f'
): string | null {
  if (tempC === null) return null;
  const val = unit === 'f' ? Math.round((tempC * 9) / 5 + 32) : Math.round(tempC);
  const sym = unit === 'f' ? '°F' : '°C';
  return label ? `${val}${sym} ${label}` : `${val}${sym}`;
}
