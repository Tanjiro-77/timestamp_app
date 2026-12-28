import { Platform } from 'react-native';

/**
 * Industrial Enterprise Design System — built for utility, infrastructure,
 * and engineering field documentation (consistent across all screen sizes).
 */
export const COLORS = {
  bg: '#08090C',
  surface: '#111318',
  surfaceElevated: '#191C24',
  // High-contrast enterprise frosted dark surfaces (readable on IPS & OLED in daylight)
  glassFill: 'rgba(13, 16, 22, 0.84)',
  glassFillStrong: 'rgba(11, 13, 18, 0.94)',
  glassSheet: '#0B0D12',
  glassBorder: 'rgba(255, 255, 255, 0.16)',
  glassHighlight: 'rgba(255, 255, 255, 0.28)',
  surfaceGlass: 'rgba(13, 16, 22, 0.80)',
  surfaceGlassStrong: 'rgba(11, 13, 18, 0.94)',
  hairline: 'rgba(255, 255, 255, 0.11)',
  hairlineStrong: 'rgba(255, 255, 255, 0.20)',
  textPrimary: '#F8FAFC',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  accent: '#F5A524', // Industrial Signal Amber
  accentDim: 'rgba(245, 165, 36, 0.15)',
  accentBorder: 'rgba(245, 165, 36, 0.48)',
  ok: '#22C55E', // Verified Green
  warn: '#F5A524',
  error: '#EF4444',
  rec: '#DC2626',
  white: '#FFFFFF',
  black: '#000000',
} as const;

export const GLASS_PILL = {
  backgroundColor: COLORS.glassFill,
  borderWidth: 1,
  borderColor: COLORS.glassBorder,
  borderTopColor: COLORS.glassHighlight,
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
} as const;

export const FONTS = {
  mono: Platform.select({
    ios: 'Menlo',
    android: 'monospace',
    default: 'monospace',
  }),
  sans: Platform.select({
    ios: 'System',
    android: 'sans-serif',
    default: 'System',
  }),
  sansMedium: Platform.select({
    ios: 'System',
    android: 'sans-serif-medium',
    default: 'System',
  }),
} as const;

export const RADII = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 20,
  pill: 999,
} as const;

export const FONT_SCALE_MAP = {
  sm: 0.86,
  md: 1.0,
  lg: 1.15,
  xl: 1.32,
} as const;

export const LOGO_SIZE_MAP = {
  sm: 26,
  md: 36,
  lg: 48,
} as const;

/** Prevents oversized Android system fonts from breaking camera chrome across devices */
export const MAX_CHROME_FONT_SCALE = 1.15;
