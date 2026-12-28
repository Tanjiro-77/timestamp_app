import { format } from 'date-fns';
import type {
  AltitudeUnit,
  CoordinateFormat,
  DateStyleId,
  SpeedUnit,
} from '../types/watermark';

export const SIMPLE_DATE_STYLES: readonly {
  id: DateStyleId;
  label: string;
  pattern: string;
}[] = [
  { id: 'dmy_mon', label: '28 Dec 2026', pattern: 'dd MMM yyyy' },
  { id: 'dmy_slash', label: '28/12/2026', pattern: 'dd/MM/yyyy' },
  { id: 'dmy_dash', label: '28-12-2026', pattern: 'dd-MM-yyyy' },
  { id: 'ymd_dash', label: '2026-12-28', pattern: 'yyyy-MM-dd' },
  { id: 'mdy_slash', label: '12/28/2026', pattern: 'MM/dd/yyyy' },
  { id: 'day_dmy', label: 'Mon, 28 Dec', pattern: 'EEE, dd MMM' },
];

export function formatSimpleDateTime(
  date: Date,
  options: {
    showDate: boolean;
    showTime: boolean;
    showSeconds: boolean;
    dateStyle: DateStyleId;
    clock12h: boolean;
    prefix?: string;
    suffix?: string;
  }
): string {
  const parts: string[] = [];
  if (options.showDate) {
    const def =
      SIMPLE_DATE_STYLES.find((d) => d.id === options.dateStyle) ??
      SIMPLE_DATE_STYLES[0];
    parts.push(format(date, def.pattern));
  }
  if (options.showTime) {
    const timePat = options.clock12h
      ? options.showSeconds
        ? 'hh:mm:ss a'
        : 'hh:mm a'
      : options.showSeconds
        ? 'HH:mm:ss'
        : 'HH:mm';
    parts.push(format(date, timePat));
  }
  if (parts.length === 0) return '';
  const base = parts.join('  ');
  const p = (options.prefix ?? '').trim();
  const s = (options.suffix ?? '').trim();
  return `${p ? `${p} ` : ''}${base}${s ? ` ${s}` : ''}`;
}

export interface TimestampFormatOption {
  id: number;
  label: string;
  pattern: string;
  category: 'ISO' | 'Numeric' | 'Editorial' | 'Compact';
}

/**
 * 61 curated timestamp format patterns (matching full Timestamp Camera parity).
 */
export const TIMESTAMP_FORMATS: readonly TimestampFormatOption[] = [
  // ISO & Technical (0..11)
  { id: 0, label: 'ISO DateTime 24h', pattern: 'yyyy-MM-dd HH:mm:ss', category: 'ISO' },
  { id: 1, label: 'ISO Slash 24h', pattern: 'yyyy/MM/dd HH:mm:ss', category: 'ISO' },
  { id: 2, label: 'ISO 12h', pattern: 'yyyy-MM-dd hh:mm:ss a', category: 'ISO' },
  { id: 3, label: 'ISO Slash 12h', pattern: 'yyyy/MM/dd hh:mm:ss a', category: 'ISO' },
  { id: 4, label: 'ISO Weekday 24h', pattern: 'yyyy-MM-dd EEE HH:mm:ss', category: 'ISO' },
  { id: 5, label: 'ISO Weekday 12h', pattern: 'yyyy-MM-dd EEE hh:mm:ss a', category: 'ISO' },
  { id: 6, label: 'ISO Dot 24h', pattern: 'yyyy.MM.dd HH:mm:ss', category: 'ISO' },
  { id: 7, label: 'ISO No Seconds', pattern: 'yyyy-MM-dd HH:mm', category: 'ISO' },
  { id: 8, label: 'ISO Date Only', pattern: 'yyyy-MM-dd', category: 'ISO' },
  { id: 9, label: 'ISO TZ Offset', pattern: 'yyyy-MM-dd HH:mm:ss XXX', category: 'ISO' },
  { id: 10, label: 'ISO UTC T', pattern: "yyyy-MM-dd'T'HH:mm:ss", category: 'ISO' },
  { id: 11, label: 'ISO Full Weekday', pattern: 'yyyy-MM-dd EEEE HH:mm:ss', category: 'ISO' },

  // Numeric Regional (12..23)
  { id: 12, label: 'IN/EU Slash 24h', pattern: 'dd/MM/yyyy HH:mm:ss', category: 'Numeric' },
  { id: 13, label: 'IN/EU Slash 12h', pattern: 'dd/MM/yyyy hh:mm:ss a', category: 'Numeric' },
  { id: 14, label: 'IN/EU Dash 24h', pattern: 'dd-MM-yyyy HH:mm:ss', category: 'Numeric' },
  { id: 15, label: 'IN/EU Dash 12h', pattern: 'dd-MM-yyyy hh:mm:ss a', category: 'Numeric' },
  { id: 16, label: 'IN/EU Dot 24h', pattern: 'dd.MM.yyyy HH:mm:ss', category: 'Numeric' },
  { id: 17, label: 'IN/EU Short Year', pattern: 'dd/MM/yy HH:mm:ss', category: 'Numeric' },
  { id: 18, label: 'US Slash 12h', pattern: 'MM/dd/yyyy hh:mm:ss a', category: 'Numeric' },
  { id: 19, label: 'US Slash 24h', pattern: 'MM/dd/yyyy HH:mm:ss', category: 'Numeric' },
  { id: 20, label: 'US Dash 12h', pattern: 'MM-dd-yyyy hh:mm:ss a', category: 'Numeric' },
  { id: 21, label: 'US Dash 24h', pattern: 'MM-dd-yyyy HH:mm:ss', category: 'Numeric' },
  { id: 22, label: 'US Short Year', pattern: 'MM/dd/yy hh:mm a', category: 'Numeric' },
  { id: 23, label: 'EU No Seconds', pattern: 'dd/MM/yyyy HH:mm', category: 'Numeric' },

  // Editorial Named Months (24..44)
  { id: 24, label: 'Day Mon Year 24h', pattern: 'dd MMM yyyy HH:mm:ss', category: 'Editorial' },
  { id: 25, label: 'Day Mon Year 12h', pattern: 'dd MMM yyyy hh:mm:ss a', category: 'Editorial' },
  { id: 26, label: 'Day Mon Short 24h', pattern: 'dd MMM yy HH:mm:ss', category: 'Editorial' },
  { id: 27, label: 'Day Mon Short 12h', pattern: 'dd MMM yy hh:mm a', category: 'Editorial' },
  { id: 28, label: 'Day Full Month 24h', pattern: 'dd MMMM yyyy HH:mm:ss', category: 'Editorial' },
  { id: 29, label: 'Day Full Month 12h', pattern: 'dd MMMM yyyy hh:mm a', category: 'Editorial' },
  { id: 30, label: 'Mon Day Year 12h', pattern: 'MMM dd, yyyy hh:mm:ss a', category: 'Editorial' },
  { id: 31, label: 'Mon Day Year 24h', pattern: 'MMM dd, yyyy HH:mm:ss', category: 'Editorial' },
  { id: 32, label: 'Mon Day No Sec', pattern: 'MMM dd, yyyy hh:mm a', category: 'Editorial' },
  { id: 33, label: 'Full Month US 12h', pattern: 'MMMM dd, yyyy hh:mm a', category: 'Editorial' },
  { id: 34, label: 'Full Month US 24h', pattern: 'MMMM dd, yyyy HH:mm:ss', category: 'Editorial' },
  { id: 35, label: 'Weekday Day Mon', pattern: 'EEE, dd MMM yyyy HH:mm:ss', category: 'Editorial' },
  { id: 36, label: 'Weekday Day Mon 12h', pattern: 'EEE, dd MMM yyyy hh:mm a', category: 'Editorial' },
  { id: 37, label: 'Weekday Mon Day', pattern: 'EEE, MMM dd yyyy HH:mm', category: 'Editorial' },
  { id: 38, label: 'Weekday Mon Day 12h', pattern: 'EEE, MMM dd yyyy hh:mm a', category: 'Editorial' },
  { id: 39, label: 'Full Day + Date', pattern: 'EEEE, dd MMMM yyyy', category: 'Editorial' },
  { id: 40, label: 'Full Day + Time 24h', pattern: 'EEEE, dd MMM yyyy HH:mm', category: 'Editorial' },
  { id: 41, label: 'Full Day + Time 12h', pattern: 'EEEE, dd MMM yyyy hh:mm a', category: 'Editorial' },
  { id: 42, label: 'Date Only Mon', pattern: 'dd MMM yyyy', category: 'Editorial' },
  { id: 43, label: 'Date Only US', pattern: 'MMM dd, yyyy', category: 'Editorial' },
  { id: 44, label: 'Date Only Full', pattern: 'dd MMMM yyyy', category: 'Editorial' },

  // Compact & Field Log (45..60)
  { id: 45, label: '24h Time Only', pattern: 'HH:mm:ss', category: 'Compact' },
  { id: 46, label: '12h Time Only', pattern: 'hh:mm:ss a', category: 'Compact' },
  { id: 47, label: '24h Short Time', pattern: 'HH:mm', category: 'Compact' },
  { id: 48, label: '12h Short Time', pattern: 'hh:mm a', category: 'Compact' },
  { id: 49, label: 'Day/Mon + Time', pattern: 'dd/MM HH:mm:ss', category: 'Compact' },
  { id: 50, label: 'Mon/Day + Time', pattern: 'MM/dd HH:mm:ss', category: 'Compact' },
  { id: 51, label: 'Short Date + 24h', pattern: 'dd MMM · HH:mm:ss', category: 'Compact' },
  { id: 52, label: 'Short Date + 12h', pattern: 'dd MMM · hh:mm a', category: 'Compact' },
  { id: 53, label: 'Compact Stamp', pattern: 'yyyyMMdd · HHmmss', category: 'Compact' },
  { id: 54, label: 'Year/Month/Day', pattern: 'yyyy · MM · dd · HH:mm', category: 'Compact' },
  { id: 55, label: 'Day + 24h', pattern: 'EEE HH:mm:ss', category: 'Compact' },
  { id: 56, label: 'Day + 12h', pattern: 'EEE hh:mm a', category: 'Compact' },
  { id: 57, label: 'Slash EU + Day', pattern: 'EEE dd/MM/yyyy HH:mm', category: 'Compact' },
  { id: 58, label: 'Slash US + Day', pattern: 'EEE MM/dd/yyyy hh:mm a', category: 'Compact' },
  { id: 59, label: 'Dot EU Date Only', pattern: 'dd.MM.yyyy', category: 'Compact' },
  { id: 60, label: 'Full Log + Zone', pattern: 'dd MMM yyyy · HH:mm:ss zzz', category: 'Compact' },
];

export function formatTimestamp(
  date: Date,
  formatId: number,
  showMilliseconds: boolean,
  prefix = '',
  suffix = ''
): string {
  const safeFormat = TIMESTAMP_FORMATS[formatId] ?? TIMESTAMP_FORMATS[0];
  let base = format(date, safeFormat.pattern);
  if (showMilliseconds) {
    const ms = String(date.getMilliseconds()).padStart(3, '0');
    if (base.includes(' AM') || base.includes(' PM')) {
      base = base.replace(/( (?:AM|PM))$/, `.${ms}$1`);
    } else if (/:\d{2}(?:\b|$)/.test(base)) {
      base = base.replace(/(\d{2}:\d{2}(?::\d{2})?)/, `$1.${ms}`);
    } else {
      base = `${base}.${ms}`;
    }
  }
  const p = prefix.trim();
  const s = suffix.trim();
  return `${p ? `${p} ` : ''}${base}${s ? ` ${s}` : ''}`;
}

function toDMS(value: number, positive: string, negative: string): string {
  const dir = value >= 0 ? positive : negative;
  const abs = Math.abs(value);
  const deg = Math.floor(abs);
  const minFloat = (abs - deg) * 60;
  const min = Math.floor(minFloat);
  const sec = (minFloat - min) * 60;
  return `${deg}°${String(min).padStart(2, '0')}'${sec.toFixed(1).padStart(4, '0')}"${dir}`;
}

export function formatCoordinates(
  lat: number | null,
  lon: number | null,
  coordFormat: CoordinateFormat,
  decimals: 4 | 5 | 6 = 6,
  showLabels = false
): string | null {
  if (lat === null || lon === null) return null;
  if (coordFormat === 'dms') {
    const latStr = toDMS(lat, 'N', 'S');
    const lonStr = toDMS(lon, 'E', 'W');
    return showLabels ? `LAT ${latStr}  LON ${lonStr}` : `${latStr}  ${lonStr}`;
  }
  const latDir = lat >= 0 ? 'N' : 'S';
  const lonDir = lon >= 0 ? 'E' : 'W';
  const latStr = `${Math.abs(lat).toFixed(decimals)}° ${latDir}`;
  const lonStr = `${Math.abs(lon).toFixed(decimals)}° ${lonDir}`;
  return showLabels ? `LAT ${latStr}, LON ${lonStr}` : `${latStr}, ${lonStr}`;
}

const CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

export function formatHeading(deg: number | null): string | null {
  if (deg === null || Number.isNaN(deg)) return null;
  const normalized = ((Math.round(deg) % 360) + 360) % 360;
  const idx = Math.round(normalized / 45) % 8;
  return `${String(normalized).padStart(3, '0')}° ${CARDINALS[idx]}`;
}

export function formatAltitude(meters: number | null, unit: AltitudeUnit = 'm'): string | null {
  if (meters === null || Number.isNaN(meters)) return null;
  if (unit === 'ft') {
    return `${Math.round(meters * 3.28084)} ft`;
  }
  return `${Math.round(meters)} m`;
}

export function formatSpeed(speedMs: number | null, unit: SpeedUnit = 'kmh'): string | null {
  if (speedMs === null || Number.isNaN(speedMs) || speedMs < 0) return null;
  if (unit === 'mph') {
    const mph = speedMs * 2.23694;
    return `${mph < 0.3 ? '0.0' : mph.toFixed(1)} mph`;
  }
  if (unit === 'ms') {
    return `${speedMs < 0.2 ? '0.0' : speedMs.toFixed(1)} m/s`;
  }
  const kmh = speedMs * 3.6;
  return `${kmh < 0.5 ? '0.0' : kmh.toFixed(1)} km/h`;
}

export function formatRecordingDuration(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Deterministic 6-character audit verification ID computed from timestamp + coordinates.
 */
export function computeVerifyCode(
  date: Date,
  lat: number | null,
  lon: number | null,
  seq: number
): string {
  const payload = `${Math.floor(date.getTime() / 1000)}|${lat?.toFixed(5) ?? '0'}|${lon?.toFixed(5) ?? '0'}|${seq}`;
  let h = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    h ^= payload.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const hex = (h >>> 0).toString(16).toUpperCase().padStart(8, '0');
  return `ID-${hex.slice(0, 6)}`;
}
