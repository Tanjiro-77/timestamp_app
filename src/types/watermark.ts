export type WatermarkPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'center'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export type OverlayCorner =
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right';

export type WatermarkTemplate = 'minimal' | 'card' | 'technical' | 'classic';

export type CoordinateFormat = 'decimal' | 'dms';

export type AltitudeUnit = 'm' | 'ft';

export type SpeedUnit = 'kmh' | 'mph' | 'ms';

export type FontScale = 'sm' | 'md' | 'lg' | 'xl';

export type FontFamilyId = 'mono' | 'sans' | 'serif' | 'condensed';

export type FontWeightId = 'normal' | 'bold';

export type TextAlignOverride = 'auto' | 'left' | 'center' | 'right';

export type LetterSpacingId = 'tight' | 'normal' | 'wide';

export type MarginPreset = 'compact' | 'normal' | 'spacious';

export type CornerPreset = 'sharp' | 'soft' | 'round';

export type PlateStyle = 'none' | 'plate' | 'glass';

export type BgColorId = 'black' | 'slate' | 'navy' | 'amber' | 'white';

export type BorderStyleId = 'none' | 'subtle' | 'accent' | 'solid';

export type DateStyleId = 'dmy_mon' | 'dmy_slash' | 'dmy_dash' | 'ymd_dash' | 'mdy_slash' | 'day_dmy';

export type BoxWidthPreset = 'narrow' | 'normal' | 'wide' | 'full';

export type AccentBarSide = 'auto' | 'left' | 'right' | 'top' | 'bottom';

export type TextCaseMode = 'normal' | 'upper';

export type LogoSize = 'sm' | 'md' | 'lg';

export type CornerLogoSource = 'emblem' | 'banner' | 'custom';

export type MapStyleId = 'standard' | 'topo' | 'mono';

export type ExportResolutionId = 'high' | 'max' | 'ultra';

export type PhotoLookId = 'original' | 'warm' | 'cool' | 'vivid' | 'matte' | 'cinema';

export type TempUnit = 'c' | 'f';

export type DefectStatusId = 'none' | 'ok' | 'minor' | 'major' | 'critical';

export type PhotoPhaseId = 'none' | 'before' | 'after' | 'defect' | 'reading';

export type StampRowId =
  | 'header'
  | 'project'
  | 'asset'
  | 'readings'
  | 'datetime'
  | 'divider'
  | 'address'
  | 'coords'
  | 'meta'
  | 'note'
  | 'footer';

export const DEFAULT_ROW_ORDER: readonly StampRowId[] = [
  'header',
  'project',
  'asset',
  'readings',
  'datetime',
  'divider',
  'address',
  'coords',
  'meta',
  'note',
  'footer',
];

export type SignatureFrameId = 'none' | 'black' | 'white';

export type PresetId = 'field' | 'delivery' | 'travel' | 'clean' | 'custom';

export type CameraCaptureMode = 'picture' | 'video';

export type CameraAspectRatio = '4:3' | '16:9' | '1:1';

export type FlashSetting = 'off' | 'auto' | 'on';

export type TimerSeconds = 0 | 3 | 5 | 10;

export interface WatermarkConfig {
  presetId: PresetId;
  template: WatermarkTemplate;
  position: WatermarkPosition;
  textAlign: TextAlignOverride;
  marginPreset: MarginPreset;
  formatId: number; // 0..60 (61 formats)
  // Master visibility toggles (every single element can be removed)
  showWatermarkCard: boolean;
  showPresetsBar: boolean;
  showZoomBar: boolean;
  showGpsPill: boolean;
  showLevelLine: boolean;
  showFlashBtn: boolean;
  showTorchBtn: boolean;
  showSaverBtn: boolean;
  showGalleryBtn: boolean;
  showFlipBtn: boolean;
  showTimerBtn: boolean;
  // Galaxy Ultra Photo Customizations
  photoLook: PhotoLookId;
  signatureFrame: SignatureFrameId;
  // Time
  showDateTime: boolean;
  showDate: boolean;
  showTime: boolean;
  showSeconds: boolean;
  dateStyle: DateStyleId;
  clock12h: boolean;
  showMilliseconds: boolean;
  useNetworkTime: boolean;
  datePrefix: string;
  dateSuffix: string;
  // Telemetry
  showCoordinates: boolean;
  coordFormat: CoordinateFormat;
  coordDecimals: 4 | 5 | 6;
  showCoordLabels: boolean;
  showAddress: boolean;
  showAltitude: boolean;
  altitudeUnit: AltitudeUnit;
  showSpeed: boolean;
  speedUnit: SpeedUnit;
  showCompass: boolean;
  showAccuracy: boolean;
  showWeather: boolean;
  weatherUnit: TempUnit;
  showVerifyCode: boolean;
  // Live Mini-Map overlay
  showMiniMap: boolean;
  mapStyle: MapStyleId;
  mapZoom: number; // 13..18
  mapSize: LogoSize; // sm/md/lg
  mapOpacity: number; // 0.5..1.0
  mapPosition: OverlayCorner;
  // Live Compass Dial overlay
  showCompassDial: boolean;
  compassPosition: OverlayCorner;
  compassSize: LogoSize;
  // Custom text, tags, counter, logo
  showProjectName: boolean;
  projectName: string;
  showInspector: boolean;
  inspectorName: string;
  inspectorPrefix: string;
  showAssetTag: boolean;
  assetTag: string;
  assetPrefix: string;
  showPtwNumber: boolean;
  ptwNumber: string;
  showReadings: boolean;
  readingLabel: string;
  readingValue: string;
  photoPhase: PhotoPhaseId;
  defectStatus: DefectStatusId;
  showTamperBadge: boolean;
  showCustomText: boolean;
  customText: string;
  showNoteLabel: boolean;
  noteLabel: string;
  showSequenceNumber: boolean;
  sequenceNumber: number;
  sequencePrefix: string;
  customAddress: string;
  customCoordinates: string;
  showExtraFooter: boolean;
  extraFooterText: string;
  rowOrder: StampRowId[];
  logoUri: string | null;
  logoSize: LogoSize;
  logoOpacity: number;
  // Dedicated corner corporate logo (POWERGRID emblem / banner / custom — OFF by default)
  showCornerLogo: boolean;
  cornerLogoSource: CornerLogoSource;
  cornerLogoPosition: OverlayCorner;
  cornerLogoSize: LogoSize;
  cornerLogoOpacity: number;
  // Style
  fontFamily: FontFamilyId;
  fontWeight: FontWeightId;
  letterSpacing: LetterSpacingId;
  fontScale: FontScale;
  fontScaleCustom: number | null;
  textColor: string;
  textShadow: boolean;
  textShadowStrength: number; // 0..1
  opacity: number; // 0.15..1.0
  plateStyle: PlateStyle;
  bgColor: BgColorId;
  bgColorHex: string | null;
  bgOpacity: number; // 0..1.0
  borderStyle: BorderStyleId;
  borderWidthPx: number | null; // 0..4
  borderColorHex: string | null; // custom border color
  accentColor: string;
  accentBarWidthPx: number | null; // 1..8
  accentBarSide: AccentBarSide;
  tagColorHex: string | null; // optional override; null = follow All Text Color
  dateTimeScale: number | null; // 0.7..1.8 relative to body text
  textCase: TextCaseMode;
  dividerWidthPx: number | null; // 0.5..4
  dividerColorHex: string | null; // null = follow All Text Color
  recentColors: string[];
  cornerPreset: CornerPreset;
  cornerRadiusPx: number | null; // 0..24
  boxPadding: MarginPreset;
  boxPaddingPx: number | null; // 0..28
  boxWidth: BoxWidthPreset;
  boxWidthPct: number | null; // 40..100
  marginPx: number | null; // 0..36
  letterSpacingPx: number | null; // -1..4
  lineGapPx: number | null; // 0..10
  showAccentBar: boolean;
  showDivider: boolean;
  showBadgePills: boolean;
  showNetBadge: boolean;
  // Camera & capture preferences
  exportResolution: ExportResolutionId;
  autoSave: boolean;
  shutterSound: boolean;
  showGrid: boolean;
  waitForGps: boolean;
  muteVideo: boolean;
  mirrorFront: boolean;
  embedExif: boolean;
  timerSeconds: TimerSeconds;
  saverBrightness: number; // 0.01..0.5
  aspectRatio: CameraAspectRatio;
}

export interface TelemetrySnapshot {
  now: Date;
  networkSynced: boolean;
  clockDriftSec: number;
  latitude: number | null;
  longitude: number | null;
  altitude: number | null;
  speedMs: number | null;
  accuracy: number | null;
  address: string | null;
  headingDeg: number | null;
  weatherTempC: number | null;
  weatherLabel: string | null;
  locationMocked: boolean;
  locationStatus: 'acquiring' | 'locked' | 'denied' | 'error' | 'off';
  sequenceNumber: number;
}

export interface CapturedMediaItem {
  id: string;
  uri: string;
  type: 'photo' | 'video';
  timestamp: Date;
  coordinates: string | null;
  address: string | null;
  sequenceNumber: number;
  width?: number;
  height?: number;
  summary?: string;
  savedToLibrary: boolean;
}

export const INK_SWATCHES: readonly { id: string; label: string; color: string }[] = [
  { id: 'white', label: 'White', color: '#F5F5F7' },
  { id: 'ivory', label: 'Ivory', color: '#EDE6D6' },
  { id: 'amber', label: 'Amber', color: '#E59F2A' },
  { id: 'yellow', label: 'Signal', color: '#F0C84B' },
  { id: 'ice', label: 'Ice', color: '#A8D8EA' },
  { id: 'lime', label: 'Lime', color: '#B7E47D' },
  { id: 'black', label: 'Black', color: '#111113' },
];

export const ACCENT_SWATCHES: readonly { id: string; label: string; color: string }[] = [
  { id: 'amber', label: 'Amber', color: '#F5A524' },
  { id: 'emerald', label: 'Green', color: '#22C55E' },
  { id: 'cyan', label: 'Cyan', color: '#06B6D4' },
  { id: 'blue', label: 'Blue', color: '#3B82F6' },
  { id: 'red', label: 'Red', color: '#EF4444' },
  { id: 'white', label: 'White', color: '#F8FAFC' },
];

export const BG_COLORS: Record<BgColorId, { label: string; rgb: string }> = {
  black: { label: 'BLACK', rgb: '0, 0, 0' },
  slate: { label: 'SLATE', rgb: '24, 28, 34' },
  navy: { label: 'NAVY', rgb: '12, 24, 42' },
  amber: { label: 'AMBER', rgb: '42, 28, 10' },
  white: { label: 'WHITE', rgb: '245, 245, 247' },
};

export const EXPORT_RESOLUTION_PX: Record<ExportResolutionId, number> = {
  high: 2048,
  max: 3000,
  ultra: 3840,
};

export interface PhotoLookDef {
  id: PhotoLookId;
  label: string;
  overlayColor: string;
}

export const PHOTO_LOOKS: readonly PhotoLookDef[] = [
  { id: 'original', label: 'ORIGINAL', overlayColor: 'transparent' },
  { id: 'warm', label: 'WARM', overlayColor: 'rgba(255, 168, 76, 0.14)' },
  { id: 'cool', label: 'COOL', overlayColor: 'rgba(92, 168, 255, 0.14)' },
  { id: 'vivid', label: 'SUNSET', overlayColor: 'rgba(255, 110, 90, 0.13)' },
  { id: 'matte', label: 'MATTE', overlayColor: 'rgba(220, 224, 232, 0.11)' },
  { id: 'cinema', label: 'CINEMA', overlayColor: 'rgba(18, 42, 48, 0.20)' },
];

export const DEFAULT_CONFIG: WatermarkConfig = {
  presetId: 'field',
  template: 'card',
  position: 'bottom-left',
  textAlign: 'auto',
  marginPreset: 'normal',
  formatId: 0,
  showWatermarkCard: true,
  showPresetsBar: false,
  showZoomBar: true,
  showGpsPill: true,
  showLevelLine: true,
  showFlashBtn: true,
  showTorchBtn: true,
  showSaverBtn: true,
  showGalleryBtn: true,
  showFlipBtn: true,
  showTimerBtn: true,
  photoLook: 'original',
  signatureFrame: 'none',
  showDateTime: true,
  showDate: true,
  showTime: true,
  showSeconds: false,
  dateStyle: 'dmy_mon',
  clock12h: true,
  showMilliseconds: false,
  useNetworkTime: true,
  datePrefix: '',
  dateSuffix: '',
  showCoordinates: true,
  coordFormat: 'decimal',
  coordDecimals: 6,
  showCoordLabels: false,
  showAddress: true,
  showAltitude: true,
  altitudeUnit: 'm',
  showSpeed: false,
  speedUnit: 'kmh',
  showCompass: true,
  showAccuracy: true,
  showWeather: false,
  weatherUnit: 'c',
  showVerifyCode: true,
  showMiniMap: false,
  mapStyle: 'standard',
  mapZoom: 16,
  mapSize: 'sm',
  mapOpacity: 0.92,
  mapPosition: 'top-right',
  showCompassDial: true,
  compassPosition: 'top-left',
  compassSize: 'sm',
  showProjectName: false,
  projectName: '',
  showInspector: false,
  inspectorName: '',
  inspectorPrefix: 'EMP',
  showAssetTag: false,
  assetTag: '',
  assetPrefix: 'ASSET',
  showPtwNumber: false,
  ptwNumber: '',
  showReadings: false,
  readingLabel: 'SF6',
  readingValue: '',
  photoPhase: 'none',
  defectStatus: 'none',
  showTamperBadge: true,
  showCustomText: false,
  customText: '',
  showNoteLabel: true,
  noteLabel: 'INSPECTION',
  showSequenceNumber: true,
  sequenceNumber: 1,
  sequencePrefix: '#',
  customAddress: '',
  customCoordinates: '',
  showExtraFooter: false,
  extraFooterText: '',
  rowOrder: [...DEFAULT_ROW_ORDER],
  logoUri: null,
  logoSize: 'md',
  logoOpacity: 0.95,
  showCornerLogo: false,
  cornerLogoSource: 'emblem',
  cornerLogoPosition: 'top-right',
  cornerLogoSize: 'md',
  cornerLogoOpacity: 0.95,
  fontFamily: 'mono',
  fontWeight: 'bold',
  letterSpacing: 'normal',
  fontScale: 'md',
  fontScaleCustom: null,
  textColor: '#F5F5F7',
  textShadow: true,
  textShadowStrength: 0.88,
  opacity: 1,
  plateStyle: 'glass',
  bgColor: 'black',
  bgColorHex: null,
  bgOpacity: 0.72,
  borderStyle: 'subtle',
  borderWidthPx: null,
  borderColorHex: null,
  accentColor: '#F5A524',
  accentBarWidthPx: null,
  accentBarSide: 'auto',
  tagColorHex: null,
  dateTimeScale: null,
  textCase: 'normal',
  dividerWidthPx: null,
  dividerColorHex: null,
  recentColors: [],
  cornerPreset: 'soft',
  cornerRadiusPx: null,
  boxPadding: 'normal',
  boxPaddingPx: null,
  boxWidth: 'normal',
  boxWidthPct: null,
  marginPx: null,
  letterSpacingPx: null,
  lineGapPx: null,
  showAccentBar: true,
  showDivider: true,
  showBadgePills: true,
  showNetBadge: true,
  exportResolution: 'ultra',
  autoSave: true,
  shutterSound: false,
  showGrid: true,
  waitForGps: false,
  muteVideo: false,
  mirrorFront: true,
  embedExif: true,
  timerSeconds: 0,
  saverBrightness: 0.04,
  aspectRatio: '4:3',
};

export interface PresetDefinition {
  id: PresetId;
  label: string;
  description: string;
  overrides: Partial<WatermarkConfig>;
}

export const PRESETS: readonly PresetDefinition[] = [
  {
    id: 'field',
    label: 'FIELD',
    description: 'Official data card with map, compass, GPS & ID',
    overrides: {
      template: 'card',
      position: 'bottom-left',
      textAlign: 'auto',
      formatId: 0,
      showDateTime: true,
      showMilliseconds: false,
      showCoordinates: true,
      showAddress: true,
      showAltitude: true,
      showSpeed: false,
      showCompass: true,
      showAccuracy: true,
      showMiniMap: false,
      showCompassDial: true,
      showSequenceNumber: true,
      showNoteLabel: true,
      noteLabel: 'INSPECTION',
      plateStyle: 'glass',
      bgColor: 'black',
      bgColorHex: null,
      bgOpacity: 0.56,
      showAccentBar: true,
      fontFamily: 'mono',
      fontWeight: 'bold',
      textColor: '#F5F5F7',
      fontScale: 'md',
    },
  },
  {
    id: 'delivery',
    label: 'PROOF',
    description: 'Timestamped technical bar with ms clock & map',
    overrides: {
      template: 'technical',
      position: 'bottom-center',
      textAlign: 'auto',
      formatId: 12,
      showDateTime: true,
      showMilliseconds: true,
      showCoordinates: true,
      showAddress: true,
      showAltitude: false,
      showSpeed: false,
      showCompass: false,
      showAccuracy: true,
      showMiniMap: false,
      showCompassDial: false,
      showSequenceNumber: true,
      showNoteLabel: true,
      noteLabel: 'VERIFIED',
      plateStyle: 'plate',
      bgColor: 'black',
      bgColorHex: null,
      bgOpacity: 0.72,
      showAccentBar: true,
      fontFamily: 'mono',
      fontWeight: 'bold',
      textColor: '#F5F5F7',
      fontScale: 'md',
    },
  },
  {
    id: 'travel',
    label: 'TRAVEL',
    description: 'Editorial typography stamp with location',
    overrides: {
      template: 'minimal',
      position: 'bottom-right',
      textAlign: 'auto',
      formatId: 24,
      showDateTime: true,
      showMilliseconds: false,
      showCoordinates: false,
      showAddress: true,
      showAltitude: false,
      showSpeed: false,
      showCompass: false,
      showAccuracy: false,
      showMiniMap: false,
      showCompassDial: false,
      showSequenceNumber: false,
      showNoteLabel: false,
      plateStyle: 'none',
      showAccentBar: false,
      fontFamily: 'serif',
      fontWeight: 'normal',
      textColor: '#EDE6D6',
      fontScale: 'md',
    },
  },
  {
    id: 'clean',
    label: 'TIME',
    description: 'Classic precision clock & date only',
    overrides: {
      template: 'classic',
      position: 'bottom-right',
      textAlign: 'auto',
      formatId: 1,
      showDateTime: true,
      showMilliseconds: false,
      showCoordinates: false,
      showAddress: false,
      showAltitude: false,
      showSpeed: false,
      showCompass: false,
      showAccuracy: false,
      showMiniMap: false,
      showCompassDial: false,
      showSequenceNumber: false,
      showNoteLabel: false,
      plateStyle: 'none',
      showAccentBar: false,
      fontFamily: 'mono',
      fontWeight: 'bold',
      textColor: '#E59F2A',
      fontScale: 'lg',
    },
  },
];
