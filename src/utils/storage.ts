import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  DEFAULT_CONFIG,
  type CapturedMediaItem,
  type WatermarkConfig,
} from '../types/watermark';

const CONFIG_KEY = '@timestamp_app/config_v1';
const GALLERY_KEY = '@timestamp_app/gallery_v1';

export async function loadConfig(): Promise<WatermarkConfig> {
  try {
    const raw = await AsyncStorage.getItem(CONFIG_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<WatermarkConfig>;
    return { ...DEFAULT_CONFIG, ...parsed };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export async function saveConfig(config: WatermarkConfig): Promise<void> {
  try {
    await AsyncStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Non-fatal storage error
  }
}

interface StoredMediaItem extends Omit<CapturedMediaItem, 'timestamp'> {
  timestamp: string;
}

export async function loadGallery(): Promise<CapturedMediaItem[]> {
  try {
    const raw = await AsyncStorage.getItem(GALLERY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredMediaItem[];
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      ...item,
      timestamp: new Date(item.timestamp),
    }));
  } catch {
    return [];
  }
}

export interface SavedProfile {
  id: string;
  name: string;
  savedAt: string;
  config: WatermarkConfig;
}

const PROFILES_KEY = '@timestamp_app/profiles_v1';

export async function loadProfiles(): Promise<SavedProfile[]> {
  try {
    const raw = await AsyncStorage.getItem(PROFILES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedProfile[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveProfiles(profiles: SavedProfile[]): Promise<void> {
  try {
    await AsyncStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
  } catch {
    // Non-fatal storage error
  }
}

export async function saveGallery(items: CapturedMediaItem[]): Promise<void> {
  try {
    const serializable: StoredMediaItem[] = items.slice(0, 200).map((item) => ({
      ...item,
      timestamp: item.timestamp.toISOString(),
    }));
    await AsyncStorage.setItem(GALLERY_KEY, JSON.stringify(serializable));
  } catch {
    // Non-fatal storage error
  }
}
