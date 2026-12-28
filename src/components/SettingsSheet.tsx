import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { formatWeather } from '../hooks/useWeather';
import { COLORS, FONTS, RADII } from '../theme/tokens';
import {
  ACCENT_SWATCHES,
  BG_COLORS,
  DEFAULT_ROW_ORDER,
  INK_SWATCHES,
  PHOTO_LOOKS,
  type AccentBarSide,
  type AltitudeUnit,
  type BgColorId,
  type BorderStyleId,
  type BoxWidthPreset,
  type CameraAspectRatio,
  type CoordinateFormat,
  type CornerLogoSource,
  type CornerPreset,
  type DateStyleId,
  type DefectStatusId,
  type ExportResolutionId,
  type FontFamilyId,
  type FontScale,
  type FontWeightId,
  type LetterSpacingId,
  type LogoSize,
  type MapStyleId,
  type MarginPreset,
  type OverlayCorner,
  type PhotoLookId,
  type PhotoPhaseId,
  type PlateStyle,
  type SignatureFrameId,
  type SpeedUnit,
  type StampRowId,
  type TelemetrySnapshot,
  type TempUnit,
  type TextAlignOverride,
  type TextCaseMode,
  type TimerSeconds,
  type WatermarkConfig,
  type WatermarkPosition,
  type WatermarkTemplate,
} from '../types/watermark';
import { getContrastTextColor, normalizeHex, pushRecentColor } from '../utils/color';
import {
  computeVerifyCode,
  formatAltitude,
  formatCoordinates,
  formatHeading,
  formatSimpleDateTime,
  formatSpeed,
  SIMPLE_DATE_STYLES,
} from '../utils/formats';
import { pickCustomLogo } from '../utils/logoPicker';
import { loadProfiles, saveProfiles, type SavedProfile } from '../utils/storage';
import { AboutModal } from './AboutModal';
import { showAlert } from './AppAlert';
import { ColorPickerModal, type ColorPickerMode } from './ColorPickerModal';
import { StudioSlider } from './StudioSlider';
import { WatermarkOverlay } from './WatermarkOverlay';

type SettingsTab = 'STAMP' | 'TEXT' | 'EXTRAS' | 'CAMERA';

interface SettingsSheetProps {
  visible: boolean;
  config: WatermarkConfig;
  telemetry: TelemetrySnapshot;
  onChange: (patch: Partial<WatermarkConfig>) => void;
  onStartScan?: () => void;
  onClose: () => void;
  onReset: () => void;
}

const TABS: readonly {
  id: SettingsTab;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { id: 'STAMP', label: 'Stamp', icon: 'square-outline' },
  { id: 'TEXT', label: 'Text', icon: 'create-outline' },
  { id: 'EXTRAS', label: 'Logo & Map', icon: 'image-outline' },
  { id: 'CAMERA', label: 'Camera', icon: 'camera-outline' },
];

const POSITION_GRID: readonly (WatermarkPosition | null)[] = [
  'top-left',
  'top-center',
  'top-right',
  null,
  'center',
  null,
  'bottom-left',
  'bottom-center',
  'bottom-right',
];

const POSITION_LABELS: Record<WatermarkPosition, string> = {
  'top-left': 'Top Left',
  'top-center': 'Top Center',
  'top-right': 'Top Right',
  center: 'Middle',
  'bottom-left': 'Bottom Left',
  'bottom-center': 'Bottom Center',
  'bottom-right': 'Bottom Right',
};

const QUICK_TAGS = [
  'INSPECTION',
  'VERIFIED',
  'O&M LOG',
  'BAY CHECK',
  'TOWER PATROL',
  'SAFETY AUDIT',
  'IR THERMO',
  'SF6 GAUGE',
  'निरीक्षण',
  'सत्यापित',
];

const READING_PRESETS: readonly { label: string; placeholder: string }[] = [
  { label: 'SF6', placeholder: 'e.g. 6.4 bar' },
  { label: 'OTI/WTI', placeholder: 'e.g. 58°C / 64°C' },
  { label: 'IR ΔT', placeholder: 'e.g. +18°C' },
  { label: 'LA mA', placeholder: 'e.g. 0.82 mA' },
  { label: 'LOAD', placeholder: 'e.g. 398 kV · 420 A' },
  { label: 'EARTH Ω', placeholder: 'e.g. 0.42 Ω' },
];

const PG_WORKFLOWS: readonly {
  id: string;
  label: string;
  patch: Partial<WatermarkConfig>;
}[] = [
  {
    id: 'substation',
    label: 'Substation O&M',
    patch: {
      noteLabel: 'O&M LOG',
      showNoteLabel: true,
      assetPrefix: 'BAY',
      showAssetTag: true,
      showInspector: true,
      showDateTime: true,
      showCoordinates: true,
      showAddress: true,
      showWeather: true,
      showVerifyCode: true,
      showSequenceNumber: true,
      showTamperBadge: true,
      showWatermarkCard: true,
    },
  },
  {
    id: 'patrol',
    label: 'Tower Patrol',
    patch: {
      noteLabel: 'TOWER PATROL',
      showNoteLabel: true,
      assetPrefix: 'TWR',
      showAssetTag: true,
      showCompass: true,
      showCompassDial: true,
      showAltitude: true,
      showCoordinates: true,
      showAddress: true,
      showSequenceNumber: true,
      showVerifyCode: true,
      showWatermarkCard: true,
    },
  },
  {
    id: 'ptw',
    label: 'PTW / Safety',
    patch: {
      noteLabel: 'SAFETY AUDIT',
      showNoteLabel: true,
      showPtwNumber: true,
      showInspector: true,
      showAssetTag: true,
      defectStatus: 'ok',
      useNetworkTime: true,
      showVerifyCode: true,
      showTamperBadge: true,
      showWatermarkCard: true,
    },
  },
  {
    id: 'clean',
    label: 'Simple Time',
    patch: {
      showNoteLabel: false,
      showSequenceNumber: false,
      showAssetTag: false,
      showInspector: false,
      showPtwNumber: false,
      showReadings: false,
      showVerifyCode: false,
      showWeather: false,
      showAltitude: false,
      showSpeed: false,
      showCompass: false,
      showAccuracy: false,
      showCoordinates: false,
      showAddress: true,
      showDateTime: true,
      plateStyle: 'none',
      bgOpacity: 0,
      borderStyle: 'none',
      showAccentBar: false,
      showDivider: false,
      showBadgePills: false,
      showWatermarkCard: true,
    },
  },
];

const ROW_LABELS: Record<StampRowId, string> = {
  header: 'Tag, Photo # & Badges',
  project: 'Site / Project Name',
  asset: 'Asset ID, PTW & Employee',
  readings: 'Meter Reading',
  datetime: 'Date & Time',
  divider: 'Separator Line',
  address: 'Address / Place',
  coords: 'GPS Coordinates',
  meta: 'Compass, Altitude & Weather',
  note: 'Custom Note',
  footer: 'Bottom Footer Line',
};

export const SettingsSheet: React.FC<SettingsSheetProps> = ({
  visible,
  config,
  telemetry,
  onChange,
  onStartScan,
  onClose,
  onReset,
}) => {
  const insets = useSafeInsets();
  const [activeTab, setActiveTab] = useState<SettingsTab>('STAMP');
  const [previewExpanded, setPreviewExpanded] = useState(true);
  const [colorPickerTarget, setColorPickerTarget] = useState<
    ColorPickerMode | 'border' | 'tag' | 'divider' | null
  >(null);
  const [aboutOpen, setAboutOpen] = useState(false);

  // Collapsible secondary sections on Text / Camera tabs
  const [openExtraFields, setOpenExtraFields] = useState(false);
  const [openRowOrder, setOpenRowOrder] = useState(false);
  const [openProfiles, setOpenProfiles] = useState(false);
  const [openGpsOptions, setOpenGpsOptions] = useState(false);
  const [openCamButtons, setOpenCamButtons] = useState(false);

  const [profiles, setProfiles] = useState<SavedProfile[]>([]);
  const [profileName, setProfileName] = useState('');

  useEffect(() => {
    if (visible) {
      void loadProfiles().then(setProfiles);
    }
  }, [visible]);

  const isTextOnly = config.plateStyle === 'none' || config.bgOpacity <= 0.01;
  const isFullBar = config.template === 'technical';

  const activeBgHex = useMemo(() => {
    if (config.bgColorHex && normalizeHex(config.bgColorHex)) {
      return normalizeHex(config.bgColorHex)!;
    }
    const rgbCsv = BG_COLORS[config.bgColor]?.rgb ?? BG_COLORS.black.rgb;
    const parts = rgbCsv.split(',').map((s) => Number(s.trim()));
    if (parts.length === 3) {
      return `#${parts
        .map((n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0'))
        .join('')}`.toUpperCase();
    }
    return '#000000';
  }, [config.bgColor, config.bgColorHex]);

  const activeTimePreview = formatSimpleDateTime(telemetry.now, {
    showDate: config.showDate ?? true,
    showTime: config.showTime ?? true,
    showSeconds: config.showSeconds ?? false,
    dateStyle: config.dateStyle ?? 'dmy_mon',
    clock12h: config.clock12h ?? true,
    prefix: config.datePrefix,
    suffix: config.dateSuffix,
  });

  const handleApplyPickedColor = (hex: string) => {
    const recentColors = pushRecentColor(config.recentColors, hex);
    if (colorPickerTarget === 'accent') {
      onChange({ accentColor: hex, recentColors });
    } else if (colorPickerTarget === 'ink') {
      onChange({ textColor: hex, recentColors });
    } else if (colorPickerTarget === 'background') {
      onChange({ bgColorHex: hex, recentColors });
    } else if (colorPickerTarget === 'border') {
      onChange({
        borderColorHex: hex,
        borderStyle: config.borderStyle === 'none' ? 'solid' : config.borderStyle,
        borderWidthPx: config.borderWidthPx ?? 1.5,
        recentColors,
      });
    } else if (colorPickerTarget === 'tag') {
      onChange({ tagColorHex: hex, recentColors });
    } else if (colorPickerTarget === 'divider') {
      onChange({ dividerColorHex: hex, showDivider: true, recentColors });
    }
  };

  const pickLogo = async (setCorner = false) => {
    const uri = await pickCustomLogo(config.logoUri);
    if (uri) {
      onChange(
        setCorner
          ? { logoUri: uri, showCornerLogo: true, cornerLogoSource: 'custom' }
          : { logoUri: uri }
      );
    }
  };

  const handleSaveProfile = () => {
    const clean = profileName.trim();
    if (!clean) {
      showAlert('Name Required', 'Enter a short name like "Mataur 765kV" first.');
      return;
    }
    const next: SavedProfile[] = [
      {
        id: String(Date.now()),
        name: clean,
        savedAt: new Date().toISOString(),
        config: { ...config },
      },
      ...profiles,
    ];
    setProfiles(next);
    setProfileName('');
    void saveProfiles(next);
  };

  const handleDeleteProfile = (id: string) => {
    const next = profiles.filter((p) => p.id !== id);
    setProfiles(next);
    void saveProfiles(next);
  };

  const renderRowPreview = (rowId: StampRowId): string => {
    switch (rowId) {
      case 'header':
        return [
          config.showNoteLabel && config.noteLabel.trim() ? config.noteLabel.trim() : null,
          config.showSequenceNumber
            ? `${config.sequencePrefix ?? '#'}${String(telemetry.sequenceNumber).padStart(4, '0')}`
            : null,
        ]
          .filter(Boolean)
          .join(' · ') || 'Hidden';
      case 'project':
        return config.showProjectName && config.projectName.trim()
          ? config.projectName.trim()
          : 'Empty';
      case 'asset':
        return config.showAssetTag && config.assetTag.trim()
          ? `${config.assetPrefix || 'ASSET'} ${config.assetTag.trim()}`
          : 'Empty';
      case 'readings':
        return config.showReadings && config.readingValue.trim()
          ? `${config.readingLabel || 'READ'}: ${config.readingValue.trim()}`
          : 'Empty';
      case 'datetime':
        return config.showDateTime && activeTimePreview ? activeTimePreview : 'Hidden';
      case 'divider':
        return config.showDivider ?? true ? '────────' : 'Hidden';
      case 'address':
        return config.showAddress
          ? config.customAddress.trim() || telemetry.address || 'Auto GPS'
          : 'Hidden';
      case 'coords':
        return config.showCoordinates
          ? config.customCoordinates.trim() ||
              formatCoordinates(
                telemetry.latitude,
                telemetry.longitude,
                config.coordFormat,
                config.coordDecimals,
                config.showCoordLabels
              ) ||
              'Auto GPS'
          : 'Hidden';
      case 'meta': {
        const items = [
          config.showCompass ? formatHeading(telemetry.headingDeg) : null,
          config.showAltitude ? formatAltitude(telemetry.altitude, config.altitudeUnit) : null,
          config.showSpeed ? formatSpeed(telemetry.speedMs, config.speedUnit) : null,
          config.showWeather
            ? formatWeather(telemetry.weatherTempC, telemetry.weatherLabel, config.weatherUnit)
            : null,
          config.showVerifyCode
            ? computeVerifyCode(
                telemetry.now,
                telemetry.latitude,
                telemetry.longitude,
                telemetry.sequenceNumber
              )
            : null,
        ].filter(Boolean);
        return items.length > 0 ? items.join(' · ') : 'Hidden';
      }
      case 'note':
        return config.showCustomText && config.customText.trim()
          ? config.customText.trim()
          : 'Empty';
      case 'footer':
        return config.showExtraFooter && config.extraFooterText.trim()
          ? config.extraFooterText.trim()
          : 'Empty';
      default:
        return ROW_LABELS[rowId];
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.screen,
          {
            paddingLeft: insets.left,
            paddingRight: insets.right,
          },
        ]}
      >
        {/* CLEAN HEADER */}
        <View
          style={[
            styles.header,
            { paddingTop: Math.max(insets.top, 10) + 6 },
          ]}
        >
          <View>
            <Text style={styles.title}>Settings</Text>
            <Text style={styles.subtitle}>Changes update live on your photo</Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => setPreviewExpanded((v) => !v)}
              style={styles.iconCircle}
              hitSlop={8}
              accessibilityLabel={previewExpanded ? 'Hide preview' : 'Show preview'}
            >
              <Ionicons
                name={previewExpanded ? 'eye-outline' : 'eye-off-outline'}
                size={18}
                color={COLORS.textSecondary}
              />
            </Pressable>
            <Pressable
              onPress={() => {
                showAlert(
                  'Reset All Settings?',
                  'Restore default settings. Your saved photos will stay safe.',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Reset', style: 'destructive', onPress: onReset },
                  ]
                );
              }}
              style={styles.resetBtn}
              hitSlop={8}
            >
              <Text style={styles.resetText}>Reset</Text>
            </Pressable>
            <Pressable onPress={onClose} style={styles.doneBtn} hitSlop={8}>
              <Text style={styles.doneText}>Done</Text>
            </Pressable>
          </View>
        </View>

        {/* COMPACT LIVE PREVIEW */}
        {previewExpanded && (
          <View style={styles.previewStage}>
            <View style={styles.previewBackdropLines} pointerEvents="none">
              <View style={[styles.previewGridV, { left: '33.3%' }]} />
              <View style={[styles.previewGridV, { left: '66.6%' }]} />
              <View style={[styles.previewGridH, { top: '50%' }]} />
            </View>
            <Text style={styles.previewBadge}>LIVE PREVIEW</Text>
            <WatermarkOverlay
              config={config}
              telemetry={telemetry}
              scaleMultiplier={0.76}
            />
          </View>
        )}

        {/* 4 CLEAR, PLAIN-ENGLISH TABS */}
        <View style={styles.tabBar}>
          {TABS.map((tab) => {
            const active = tab.id === activeTab;
            return (
              <Pressable
                key={tab.id}
                onPress={() => setActiveTab(tab.id)}
                style={[styles.tabItem, active && styles.tabItemActive]}
              >
                <Ionicons
                  name={tab.icon}
                  size={15}
                  color={active ? COLORS.black : COLORS.textSecondary}
                />
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                  style={[styles.tabText, active && styles.tabTextActive]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <ScrollView
          style={styles.body}
          contentContainerStyle={[
            styles.bodyContent,
            { paddingBottom: Math.max(insets.bottom, 12) + 32 },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* ================= TAB 1: STAMP (HOW IT LOOKS) ================= */}
          {activeTab === 'STAMP' && (
            <View style={styles.tabStack}>
              {/* Master Show/Hide */}
              <View style={styles.card}>
                <ToggleRow
                  label="Show Stamp on Photo"
                  sublabel="Turn off to take clean photos with no stamp"
                  value={config.showWatermarkCard}
                  onValueChange={(v) => onChange({ showWatermarkCard: v })}
                  last
                />
              </View>

              {/* Step 1: All 4 Visual Box Layouts */}
              <SectionHeader title="1. Box Layout (4 Styles)" />
              <View style={styles.layoutGrid}>
                {(
                  [
                    {
                      id: 'card' as WatermarkTemplate,
                      title: 'Card Box',
                      sub: 'Floating rounded box',
                      patch: {
                        template: 'card' as WatermarkTemplate,
                        plateStyle: 'glass' as PlateStyle,
                        bgOpacity: config.bgOpacity > 0.05 ? config.bgOpacity : 0.78,
                        borderStyle: 'subtle' as BorderStyleId,
                        showAccentBar: true,
                        showDivider: true,
                        showBadgePills: true,
                      },
                      active: config.template === 'card' && !isTextOnly,
                    },
                    {
                      id: 'technical' as WatermarkTemplate,
                      title: 'Full Bar',
                      sub: 'Edge-to-edge bottom/top strip',
                      patch: {
                        template: 'technical' as WatermarkTemplate,
                        plateStyle: 'glass' as PlateStyle,
                        bgOpacity: config.bgOpacity > 0.05 ? config.bgOpacity : 0.82,
                        showAccentBar: true,
                      },
                      active: config.template === 'technical',
                    },
                    {
                      id: 'minimal' as WatermarkTemplate,
                      title: 'Text Only',
                      sub: 'No background, pure text',
                      patch: {
                        template: 'minimal' as WatermarkTemplate,
                        plateStyle: 'none' as PlateStyle,
                        bgOpacity: 0,
                        borderStyle: 'none' as BorderStyleId,
                        borderWidthPx: 0,
                        showAccentBar: false,
                        showDivider: false,
                        showBadgePills: false,
                      },
                      active: config.template === 'minimal' || (config.template === 'card' && isTextOnly),
                    },
                    {
                      id: 'classic' as WatermarkTemplate,
                      title: 'Clock Only',
                      sub: 'Big clean date & time',
                      patch: {
                        template: 'classic' as WatermarkTemplate,
                        plateStyle: 'none' as PlateStyle,
                        bgOpacity: 0,
                        borderStyle: 'none' as BorderStyleId,
                        borderWidthPx: 0,
                        showAccentBar: false,
                        showDivider: false,
                        showBadgePills: false,
                      },
                      active: config.template === 'classic',
                    },
                  ] as const
                ).map((item) => (
                  <Pressable
                    key={item.id}
                    onPress={() => onChange(item.patch)}
                    style={[
                      styles.layoutCard,
                      item.active && styles.layoutCardActive,
                    ]}
                  >
                    {/* Tiny Visual Wireframe */}
                    <View
                      style={[
                        styles.wireFrame,
                        item.active && { borderColor: 'rgba(0,0,0,0.35)', backgroundColor: 'rgba(0,0,0,0.12)' },
                      ]}
                    >
                      {item.id === 'card' && (
                        <View style={styles.wireCardBox}>
                          <View style={[styles.wireBar, { backgroundColor: item.active ? '#000' : COLORS.accent }]} />
                          <View style={styles.wireLineWrap}>
                            <View style={[styles.wireLine, { width: '78%' }]} />
                            <View style={[styles.wireLine, { width: '55%', opacity: 0.65 }]} />
                          </View>
                        </View>
                      )}
                      {item.id === 'technical' && (
                        <View style={styles.wireFullBar}>
                          <View style={[styles.wireLine, { width: '40%' }]} />
                          <View style={[styles.wireLine, { width: '35%', opacity: 0.7 }]} />
                        </View>
                      )}
                      {item.id === 'minimal' && (
                        <View style={styles.wireMinimal}>
                          <View style={[styles.wireLine, { width: '72%', backgroundColor: item.active ? '#000' : '#F8FAFC' }]} />
                          <View style={[styles.wireLine, { width: '50%', opacity: 0.7, backgroundColor: item.active ? '#000' : '#F8FAFC' }]} />
                        </View>
                      )}
                      {item.id === 'classic' && (
                        <View style={styles.wireMinimal}>
                          <View style={[styles.wireLine, { width: '78%', height: 5, backgroundColor: item.active ? '#000' : COLORS.accent }]} />
                        </View>
                      )}
                    </View>
                    <Text
                      style={[
                        styles.layoutCardTitle,
                        item.active && { color: COLORS.black },
                      ]}
                    >
                      {item.title}
                    </Text>
                    <Text
                      style={[
                        styles.layoutCardSub,
                        item.active && { color: 'rgba(0,0,0,0.68)' },
                      ]}
                    >
                      {item.sub}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {/* Step 2: Position & Edge Space */}
              <SectionHeader
                title="2. Position on Photo"
                badge={POSITION_LABELS[config.position]}
              />
              <View style={styles.cardPad}>
                <View style={styles.positionWrap}>
                  <View style={styles.posGrid}>
                    {POSITION_GRID.map((pos, idx) => {
                      if (!pos) return <View key={`empty-${idx}`} style={styles.posCellEmpty} />;
                      const active = config.position === pos;
                      return (
                        <Pressable
                          key={pos}
                          onPress={() => onChange({ position: pos })}
                          style={[styles.posCell, active && styles.posCellActive]}
                        >
                          <View style={[styles.posDot, active && styles.posDotActive]} />
                        </Pressable>
                      );
                    })}
                  </View>
                  <View style={{ flex: 1, gap: 6 }}>
                    <Text style={styles.posHelperTitle}>Tap any spot</Text>
                    <Text style={styles.posHelperSub}>
                      Moves your box or full bar (top/bottom) on the photo.
                    </Text>
                  </View>
                </View>
                <View style={{ marginTop: 12 }}>
                  <StudioSlider
                    label="Space From Photo Edge"
                    value={
                      config.marginPx ??
                      (config.marginPreset === 'compact'
                        ? 8
                        : config.marginPreset === 'spacious'
                          ? 22
                          : 13)
                    }
                    min={0}
                    max={36}
                    step={1}
                    formatValue={(v) => `${Math.round(v)} px`}
                    onChange={(v) => onChange({ marginPx: v })}
                  />
                </View>
              </View>

              {/* Step 3: Transparency & Box Size (ALL FULL SLIDERS) */}
              <SectionHeader title="3. Transparency & Box Size" />
              <View style={styles.cardPad}>
                <SegmentGroup
                  label="Box Fill"
                  options={[
                    ['none', 'No Box'],
                    ['glass', 'See-Through'],
                    ['plate', 'Solid'],
                  ]}
                  value={config.plateStyle}
                  onSelect={(v) =>
                    onChange({
                      plateStyle: v as PlateStyle,
                      bgOpacity:
                        v === 'none'
                          ? 0
                          : v === 'plate'
                            ? 1
                            : config.bgOpacity <= 0.01 || config.bgOpacity >= 0.99
                              ? 0.72
                              : config.bgOpacity,
                    })
                  }
                />
                <StudioSlider
                  label="Box Background Opacity"
                  value={config.bgOpacity}
                  min={0}
                  max={1}
                  step={0.01}
                  formatValue={(v) => (v <= 0.01 ? '0% (No Box)' : `${Math.round(v * 100)}%`)}
                  onChange={(v) =>
                    onChange({
                      bgOpacity: v,
                      plateStyle:
                        v <= 0.01
                          ? 'none'
                          : config.plateStyle === 'none'
                            ? 'glass'
                            : config.plateStyle,
                    })
                  }
                />
                <StudioSlider
                  label="Whole Stamp Opacity (Box + Text)"
                  value={config.opacity}
                  min={0.15}
                  max={1}
                  step={0.01}
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => onChange({ opacity: v })}
                />
                <View style={styles.dividerHair} />
                <View style={styles.colorHeader}>
                  <Text style={styles.colorTitle}>Box Width</Text>
                  <Pressable
                    onPress={() => onChange({ boxWidthPct: null, boxWidth: 'normal' })}
                    style={styles.autoBtn}
                  >
                    <Text style={styles.autoBtnText}>Auto</Text>
                  </Pressable>
                </View>
                <StudioSlider
                  label="Width Percentage"
                  value={config.boxWidthPct ?? (config.boxWidth === 'narrow' ? 58 : config.boxWidth === 'wide' ? 90 : config.boxWidth === 'full' ? 100 : 75)}
                  min={40}
                  max={100}
                  step={1}
                  formatValue={(v) => `${Math.round(v)}%`}
                  onChange={(v) => onChange({ boxWidthPct: v })}
                />
                <StudioSlider
                  label="Space Inside Box (Padding)"
                  value={
                    config.boxPaddingPx ??
                    (config.boxPadding === 'compact'
                      ? 7
                      : config.boxPadding === 'spacious'
                        ? 16
                        : 11)
                  }
                  min={0}
                  max={28}
                  step={1}
                  formatValue={(v) => `${Math.round(v)} px`}
                  onChange={(v) => onChange({ boxPaddingPx: v })}
                />
                <StudioSlider
                  label="Box Corners (Roundness)"
                  value={
                    config.cornerRadiusPx ??
                    (config.cornerPreset === 'sharp'
                      ? 0
                      : config.cornerPreset === 'round'
                        ? 12
                        : 6)
                  }
                  min={0}
                  max={24}
                  step={1}
                  formatValue={(v) => `${Math.round(v)} px`}
                  onChange={(v) => onChange({ cornerRadiusPx: v })}
                />
              </View>

              {/* Step 4: ALL Colors (Full 16.7M Picker for Every Single Part) */}
              <SectionHeader title="4. All Colors (Pick Any Color)" />
              <View style={styles.cardPad}>
                {/* All Text Color */}
                <View style={styles.colorHeader}>
                  <View>
                    <Text style={styles.colorTitle}>All Text Color</Text>
                    <Text style={styles.colorSub}>Changes every letter, number &amp; badge</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Pressable
                      onPress={() => onChange({ textColor: getContrastTextColor(activeBgHex) })}
                      style={styles.autoBtn}
                    >
                      <Ionicons name="contrast-outline" size={12} color={COLORS.accent} />
                      <Text style={styles.autoBtnText}>Auto</Text>
                    </Pressable>
                    <Text style={styles.hexPill}>{config.textColor.toUpperCase()}</Text>
                  </View>
                </View>
                <View style={styles.swatchRow}>
                  {INK_SWATCHES.map((sw) => {
                    const active = config.textColor.toUpperCase() === sw.color.toUpperCase();
                    return (
                      <Pressable
                        key={sw.id}
                        onPress={() => onChange({ textColor: sw.color })}
                        style={[styles.swatchRing, active && styles.swatchRingActive]}
                      >
                        <View style={[styles.swatchDot, { backgroundColor: sw.color }]} />
                      </Pressable>
                    );
                  })}
                  <Pressable
                    onPress={() => setColorPickerTarget('ink')}
                    style={styles.anyColorBtn}
                  >
                    <LinearGradient
                      colors={['#EF4444', '#F5A524', '#22C55E', '#38BDF8', '#A855F7']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.rainbowCircle}
                    />
                    <Text style={styles.anyColorText}>Any Color</Text>
                  </Pressable>
                </View>

                {/* Box Background Color */}
                <View style={styles.dividerHair} />
                <View style={styles.colorHeader}>
                  <View>
                    <Text style={styles.colorTitle}>Box Background Color</Text>
                    <Text style={styles.colorSub}>Color behind your stamp text</Text>
                  </View>
                  <Text style={styles.hexPill}>{activeBgHex}</Text>
                </View>
                <View style={[styles.segRow, { marginBottom: 8 }]}>
                  {(Object.keys(BG_COLORS) as BgColorId[]).map((id) => {
                    const active = !config.bgColorHex && config.bgColor === id;
                    return (
                      <Pressable
                        key={id}
                        onPress={() =>
                          onChange({
                            bgColor: id,
                            bgColorHex: null,
                            plateStyle: config.plateStyle === 'none' ? 'glass' : config.plateStyle,
                            bgOpacity: config.bgOpacity <= 0.01 ? 0.78 : config.bgOpacity,
                          })
                        }
                        style={[styles.segBtn, active && styles.segBtnActive]}
                      >
                        <Text style={[styles.segText, active && styles.segTextActive]}>
                          {BG_COLORS[id].label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Pressable
                  onPress={() => setColorPickerTarget('background')}
                  style={styles.wideColorBtn}
                >
                  <LinearGradient
                    colors={['#EF4444', '#F5A524', '#22C55E', '#38BDF8', '#A855F7']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.rainbowCircle}
                  />
                  <Text style={styles.wideColorText}>Pick Any Background Color</Text>
                  <View style={[styles.miniPreviewChip, { backgroundColor: activeBgHex }]} />
                </Pressable>

                {/* Side Bar Color */}
                <View style={styles.dividerHair} />
                <View style={styles.colorHeader}>
                  <View>
                    <Text style={styles.colorTitle}>Side Bar Color</Text>
                    <Text style={styles.colorSub}>Stripe on box edge, compass tick &amp; map pin</Text>
                  </View>
                  <Text style={styles.hexPill}>{config.accentColor.toUpperCase()}</Text>
                </View>
                <View style={styles.swatchRow}>
                  {ACCENT_SWATCHES.map((sw) => {
                    const active = config.accentColor.toUpperCase() === sw.color.toUpperCase();
                    return (
                      <Pressable
                        key={sw.id}
                        onPress={() => onChange({ accentColor: sw.color })}
                        style={[styles.swatchRing, active && { borderColor: sw.color }]}
                      >
                        <View style={[styles.swatchDot, { backgroundColor: sw.color }]} />
                      </Pressable>
                    );
                  })}
                  <Pressable
                    onPress={() => setColorPickerTarget('accent')}
                    style={styles.anyColorBtn}
                  >
                    <LinearGradient
                      colors={['#EF4444', '#F5A524', '#22C55E', '#38BDF8', '#A855F7']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.rainbowCircle}
                    />
                    <Text style={styles.anyColorText}>Any Color</Text>
                  </Pressable>
                </View>

                {/* Border Color */}
                <View style={styles.dividerHair} />
                <View style={styles.colorHeader}>
                  <View>
                    <Text style={styles.colorTitle}>Border Color</Text>
                    <Text style={styles.colorSub}>Outline around the entire stamp box</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    {config.borderColorHex && (
                      <Pressable
                        onPress={() => onChange({ borderColorHex: null })}
                        style={styles.autoBtn}
                      >
                        <Text style={styles.autoBtnText}>Auto</Text>
                      </Pressable>
                    )}
                    <Text style={styles.hexPill}>
                      {(config.borderColorHex ?? 'AUTO').toUpperCase()}
                    </Text>
                  </View>
                </View>
                <Pressable
                  onPress={() => setColorPickerTarget('border')}
                  style={styles.wideColorBtn}
                >
                  <LinearGradient
                    colors={['#EF4444', '#F5A524', '#22C55E', '#38BDF8', '#A855F7']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.rainbowCircle}
                  />
                  <Text style={styles.wideColorText}>Pick Any Border Color</Text>
                  <View
                    style={[
                      styles.miniPreviewChip,
                      { backgroundColor: config.borderColorHex ?? 'rgba(255,255,255,0.28)' },
                    ]}
                  />
                </Pressable>

                {/* Optional Label / Tag Color Override */}
                <View style={styles.dividerHair} />
                <View style={styles.colorHeader}>
                  <View>
                    <Text style={styles.colorTitle}>Top Label Color (Optional)</Text>
                    <Text style={styles.colorSub}>Separate color just for INSPECTION / tag</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    {config.tagColorHex && (
                      <Pressable
                        onPress={() => onChange({ tagColorHex: null })}
                        style={styles.autoBtn}
                      >
                        <Text style={styles.autoBtnText}>Match Text</Text>
                      </Pressable>
                    )}
                    <Text style={styles.hexPill}>
                      {(config.tagColorHex ?? 'TEXT').toUpperCase()}
                    </Text>
                  </View>
                </View>
                <Pressable
                  onPress={() => setColorPickerTarget('tag')}
                  style={styles.wideColorBtn}
                >
                  <LinearGradient
                    colors={['#EF4444', '#F5A524', '#22C55E', '#38BDF8', '#A855F7']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.rainbowCircle}
                  />
                  <Text style={styles.wideColorText}>Pick Top Label Color</Text>
                  <View
                    style={[
                      styles.miniPreviewChip,
                      { backgroundColor: config.tagColorHex ?? config.textColor },
                    ]}
                  />
                </Pressable>

                {/* Optional Separator Line Color */}
                <View style={styles.dividerHair} />
                <View style={styles.colorHeader}>
                  <View>
                    <Text style={styles.colorTitle}>Separator Line Color</Text>
                    <Text style={styles.colorSub}>Color of the line between time &amp; address</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    {config.dividerColorHex && (
                      <Pressable
                        onPress={() => onChange({ dividerColorHex: null })}
                        style={styles.autoBtn}
                      >
                        <Text style={styles.autoBtnText}>Auto</Text>
                      </Pressable>
                    )}
                    <Text style={styles.hexPill}>
                      {(config.dividerColorHex ?? 'AUTO').toUpperCase()}
                    </Text>
                  </View>
                </View>
                <Pressable
                  onPress={() => setColorPickerTarget('divider')}
                  style={styles.wideColorBtn}
                >
                  <LinearGradient
                    colors={['#EF4444', '#F5A524', '#22C55E', '#38BDF8', '#A855F7']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.rainbowCircle}
                  />
                  <Text style={styles.wideColorText}>Pick Line Color</Text>
                  <View
                    style={[
                      styles.miniPreviewChip,
                      { backgroundColor: config.dividerColorHex ?? config.textColor },
                    ]}
                  />
                </Pressable>
              </View>

              {/* Step 5: Borders, Bars & Badges */}
              <SectionHeader title="5. Border, Side Bar & Badges" />
              <View style={styles.cardPad}>
                <SegmentGroup
                  label="Border Style"
                  options={[
                    ['none', 'None'],
                    ['subtle', 'Soft'],
                    ['accent', 'Color'],
                    ['solid', 'Bright'],
                  ]}
                  value={config.borderStyle}
                  onSelect={(v) =>
                    onChange({
                      borderStyle: v as BorderStyleId,
                      borderWidthPx: v === 'none' ? 0 : config.borderWidthPx ?? 1.2,
                    })
                  }
                />
                <StudioSlider
                  label="Border Thickness"
                  value={
                    config.borderWidthPx ??
                    (config.borderStyle === 'none' ? 0 : 1.2)
                  }
                  min={0}
                  max={4}
                  step={0.5}
                  formatValue={(v) => (v <= 0 ? 'Off' : `${v.toFixed(1)} px`)}
                  onChange={(v) =>
                    onChange({
                      borderWidthPx: v,
                      borderStyle: v <= 0 ? 'none' : config.borderStyle === 'none' ? 'solid' : config.borderStyle,
                    })
                  }
                />
                <ToggleRow
                  label="Side Color Bar"
                  sublabel="Vertical colored stripe on edge of box"
                  value={config.showAccentBar}
                  onValueChange={(v) => onChange({ showAccentBar: v })}
                  compact
                />
                {config.showAccentBar && (
                  <View style={{ paddingTop: 6 }}>
                    <SegmentGroup
                      label="Side Bar Edge"
                      options={[
                        ['auto', 'Auto'],
                        ['left', 'Left'],
                        ['right', 'Right'],
                        ['top', 'Top'],
                        ['bottom', 'Bottom'],
                      ]}
                      value={config.accentBarSide ?? 'auto'}
                      onSelect={(v) => onChange({ accentBarSide: v as AccentBarSide })}
                    />
                    <StudioSlider
                      label="Side Bar Thickness"
                      value={config.accentBarWidthPx ?? 2.5}
                      min={1}
                      max={8}
                      step={0.5}
                      formatValue={(v) => `${v.toFixed(1)} px`}
                      onChange={(v) => onChange({ accentBarWidthPx: v })}
                    />
                  </View>
                )}
                <ToggleRow
                  label="Line Between Time & Address"
                  value={config.showDivider ?? true}
                  onValueChange={(v) => onChange({ showDivider: v })}
                  compact
                />
                {(config.showDivider ?? true) && (
                  <View style={{ paddingTop: 6 }}>
                    <StudioSlider
                      label="Line Thickness"
                      value={config.dividerWidthPx ?? 0.75}
                      min={0.5}
                      max={4}
                      step={0.25}
                      formatValue={(v) => `${v.toFixed(2)} px`}
                      onChange={(v) => onChange({ dividerWidthPx: v })}
                    />
                  </View>
                )}
                <ToggleRow
                  label="Mini Boxes Around #0001 / OK / NET"
                  sublabel="Turn off for clean plain text"
                  value={config.showBadgePills ?? true}
                  onValueChange={(v) => onChange({ showBadgePills: v })}
                  compact
                />
                <ToggleRow
                  label="Show NET Sync Badge"
                  value={config.showNetBadge ?? true}
                  onValueChange={(v) => onChange({ showNetBadge: v })}
                  compact
                />
                <ToggleRow
                  label="Show Tamper Alert (Mock GPS / Drift)"
                  value={config.showTamperBadge}
                  onValueChange={(v) => onChange({ showTamperBadge: v })}
                  compact
                  last
                />
              </View>

              {/* Step 6: Text & Font (FULL CONTROL) */}
              <SectionHeader title="6. Text & Font" />
              <View style={styles.cardPad}>
                <SegmentGroup
                  label="Font Style"
                  options={[
                    ['mono', 'Mono'],
                    ['sans', 'Clean'],
                    ['serif', 'Classic'],
                    ['condensed', 'Slim'],
                  ]}
                  value={config.fontFamily}
                  onSelect={(v) => onChange({ fontFamily: v as FontFamilyId })}
                />
                <StudioSlider
                  label="Text Size (All Text)"
                  value={
                    config.fontScaleCustom ??
                    (config.fontScale === 'sm'
                      ? 0.86
                      : config.fontScale === 'lg'
                        ? 1.15
                        : config.fontScale === 'xl'
                          ? 1.32
                          : 1)
                  }
                  min={0.55}
                  max={1.8}
                  step={0.02}
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => onChange({ fontScaleCustom: v })}
                />
                <StudioSlider
                  label="Date & Time Size Only"
                  value={config.dateTimeScale ?? 1}
                  min={0.7}
                  max={1.8}
                  step={0.02}
                  formatValue={(v) => `${Math.round(v * 100)}%`}
                  onChange={(v) => onChange({ dateTimeScale: v })}
                />
                <SegmentGroup
                  label="Letter Case"
                  options={[
                    ['normal', 'Normal'],
                    ['upper', 'ALL CAPS'],
                  ]}
                  value={config.textCase ?? 'normal'}
                  onSelect={(v) => onChange({ textCase: v as TextCaseMode })}
                />
                <SegmentGroup
                  label="Quick Size"
                  options={[
                    ['sm', 'S'],
                    ['md', 'M'],
                    ['lg', 'L'],
                    ['xl', 'XL'],
                  ]}
                  value={config.fontScale}
                  onSelect={(v) => onChange({ fontScale: v as FontScale, fontScaleCustom: null })}
                />
                <SegmentGroup
                  label="Text Alignment"
                  options={[
                    ['auto', 'Auto'],
                    ['left', 'Left'],
                    ['center', 'Center'],
                    ['right', 'Right'],
                  ]}
                  value={config.textAlign}
                  onSelect={(v) => onChange({ textAlign: v as TextAlignOverride })}
                />
                <StudioSlider
                  label="Letter Spacing"
                  value={
                    config.letterSpacingPx ??
                    (config.letterSpacing === 'tight'
                      ? -0.3
                      : config.letterSpacing === 'wide'
                        ? 1.2
                        : 0.25)
                  }
                  min={-1}
                  max={4}
                  step={0.1}
                  formatValue={(v) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}`}
                  onChange={(v) => onChange({ letterSpacingPx: v })}
                />
                <StudioSlider
                  label="Space Between Lines"
                  value={config.lineGapPx ?? 2}
                  min={0}
                  max={10}
                  step={0.5}
                  formatValue={(v) => `${v.toFixed(1)} px`}
                  onChange={(v) => onChange({ lineGapPx: v })}
                />
                <View style={styles.inlineDividerPad}>
                  <ToggleRow
                    label="Bold Text"
                    value={config.fontWeight === 'bold'}
                    onValueChange={(v) =>
                      onChange({ fontWeight: (v ? 'bold' : 'normal') as FontWeightId })
                    }
                    compact
                  />
                  <ToggleRow
                    label="Text Shadow"
                    sublabel="Helps read text over bright sky or walls"
                    value={config.textShadow}
                    onValueChange={(v) => onChange({ textShadow: v })}
                    compact
                    last={!config.textShadow}
                  />
                  {config.textShadow && (
                    <View style={{ paddingTop: 8 }}>
                      <StudioSlider
                        label="Shadow Strength"
                        value={config.textShadowStrength ?? 0.88}
                        min={0}
                        max={1}
                        step={0.02}
                        formatValue={(v) => `${Math.round(v * 100)}%`}
                        onChange={(v) => onChange({ textShadowStrength: v })}
                      />
                    </View>
                  )}
                </View>
              </View>
            </View>
          )}

          {/* ================= TAB 2: TEXT (WHAT IS WRITTEN) ================= */}
          {activeTab === 'TEXT' && (
            <View style={styles.tabStack}>
              {/* 1-Tap Quick Setups */}
              <SectionHeader title="Quick Setups" />
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={{ flexDirection: 'row', gap: 7, paddingBottom: 2 }}>
                  {PG_WORKFLOWS.map((wf) => (
                    <Pressable
                      key={wf.id}
                      onPress={() => onChange(wf.patch)}
                      style={styles.chip}
                    >
                      <Text style={styles.chipText}>{wf.label}</Text>
                    </Pressable>
                  ))}
                </View>
              </ScrollView>

              {/* Date & Time */}
              <SectionHeader title="Date & Time" />
              <View style={styles.cardPad}>
                <View style={styles.timePreviewBox}>
                  <Text style={styles.timePreviewText}>
                    {config.showDateTime && activeTimePreview ? activeTimePreview : 'Hidden'}
                  </Text>
                </View>
                <ToggleRow
                  label="Show Date & Time"
                  value={config.showDateTime}
                  onValueChange={(v) => onChange({ showDateTime: v })}
                  compact
                />
                {config.showDateTime && (
                  <>
                    <ToggleRow
                      label="Show Date"
                      value={config.showDate ?? true}
                      onValueChange={(v) => onChange({ showDate: v })}
                      compact
                    />
                    <ToggleRow
                      label="Show Time"
                      value={config.showTime ?? true}
                      onValueChange={(v) => onChange({ showTime: v })}
                      compact
                    />
                    <ToggleRow
                      label="Show Seconds"
                      sublabel="Off by default for a cleaner stamp"
                      value={config.showSeconds ?? false}
                      onValueChange={(v) => onChange({ showSeconds: v, showMilliseconds: false })}
                      compact
                    />
                    <ToggleRow
                      label="Network Time"
                      sublabel={
                        telemetry.networkSynced
                          ? 'Synced with internet clock'
                          : 'Using phone clock'
                      }
                      value={config.useNetworkTime}
                      onValueChange={(v) => onChange({ useNetworkTime: v })}
                      compact
                      last
                    />
                    <View style={{ marginTop: 10 }}>
                      <SegmentGroup
                        label="Clock Style"
                        options={[
                          ['12h', '12-hour (AM/PM)'],
                          ['24h', '24-hour'],
                        ]}
                        value={(config.clock12h ?? true) ? '12h' : '24h'}
                        onSelect={(v) => onChange({ clock12h: v === '12h' })}
                      />
                      <Text style={styles.microLabel}>Date Style</Text>
                      <View style={styles.twoColGrid}>
                        {SIMPLE_DATE_STYLES.map((st) => {
                          const active = (config.dateStyle ?? 'dmy_mon') === st.id;
                          return (
                            <Pressable
                              key={st.id}
                              onPress={() => onChange({ dateStyle: st.id as DateStyleId })}
                              style={[styles.dateChip, active && styles.dateChipActive]}
                            >
                              <Text
                                style={[
                                  styles.dateChipText,
                                  active && { color: COLORS.accent },
                                ]}
                              >
                                {st.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                      <View style={[styles.rowInputs, { marginTop: 10 }]}>
                        <TextInput
                          style={[styles.input, { flex: 1 }]}
                          value={config.datePrefix}
                          onChangeText={(t) => onChange({ datePrefix: t })}
                          placeholder="Before (e.g. DATE:)"
                          placeholderTextColor={COLORS.textMuted}
                          maxLength={14}
                        />
                        <TextInput
                          style={[styles.input, { flex: 1 }]}
                          value={config.dateSuffix}
                          onChangeText={(t) => onChange({ dateSuffix: t })}
                          placeholder="After (e.g. IST)"
                          placeholderTextColor={COLORS.textMuted}
                          maxLength={10}
                        />
                      </View>
                    </View>
                  </>
                )}
              </View>

              {/* Header Tag & Photo Number */}
              <SectionHeader title="Label & Photo Number" />
              <View style={styles.cardPad}>
                <ToggleRow
                  label="Show Top Label"
                  sublabel="e.g. INSPECTION or VERIFIED"
                  value={config.showNoteLabel}
                  onValueChange={(v) => onChange({ showNoteLabel: v })}
                  compact
                />
                {config.showNoteLabel && (
                  <View style={{ marginTop: 6, marginBottom: 8 }}>
                    <TextInput
                      style={styles.input}
                      value={config.noteLabel}
                      onChangeText={(t) => onChange({ noteLabel: t })}
                      placeholder="INSPECTION"
                      placeholderTextColor={COLORS.textMuted}
                      maxLength={24}
                    />
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      style={{ marginTop: 7 }}
                    >
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        {QUICK_TAGS.map((tag) => {
                          const active = config.noteLabel === tag;
                          return (
                            <Pressable
                              key={tag}
                              onPress={() => onChange({ noteLabel: tag })}
                              style={[styles.chipSmall, active && styles.chipActive]}
                            >
                              <Text
                                style={[
                                  styles.chipSmallText,
                                  active && { color: COLORS.accent },
                                ]}
                              >
                                {tag}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </ScrollView>
                  </View>
                )}

                <ToggleRow
                  label="Show Photo Number"
                  sublabel={`Next photo: ${config.sequencePrefix ?? '#'}${String(config.sequenceNumber).padStart(4, '0')}`}
                  value={config.showSequenceNumber}
                  onValueChange={(v) => onChange({ showSequenceNumber: v })}
                  compact
                  last={!config.showSequenceNumber}
                />
                {config.showSequenceNumber && (
                  <View style={[styles.rowInputs, { marginTop: 8, alignItems: 'center' }]}>
                    <TextInput
                      style={[styles.input, { flex: 1 }]}
                      value={config.sequencePrefix}
                      onChangeText={(t) => onChange({ sequencePrefix: t })}
                      placeholder="Prefix (#)"
                      placeholderTextColor={COLORS.textMuted}
                      maxLength={10}
                    />
                    <Pressable
                      onPress={() => onChange({ sequenceNumber: 1 })}
                      style={styles.outlineBtn}
                    >
                      <Text style={styles.outlineBtnText}>Reset to #0001</Text>
                    </Pressable>
                  </View>
                )}
              </View>

              {/* Location & Sensor Info */}
              <SectionHeader title="Location & Sensor Data" />
              <View style={styles.card}>
                <ToggleRow
                  label="Address / Place"
                  value={config.showAddress}
                  onValueChange={(v) => onChange({ showAddress: v })}
                />
                <ToggleRow
                  label="GPS Coordinates"
                  value={config.showCoordinates}
                  onValueChange={(v) => onChange({ showCoordinates: v })}
                />
                <ToggleRow
                  label="Compass Direction"
                  value={config.showCompass}
                  onValueChange={(v) => onChange({ showCompass: v })}
                />
                <ToggleRow
                  label="Altitude"
                  value={config.showAltitude}
                  onValueChange={(v) => onChange({ showAltitude: v })}
                />
                <ToggleRow
                  label="Speed"
                  value={config.showSpeed}
                  onValueChange={(v) => onChange({ showSpeed: v })}
                />
                <ToggleRow
                  label="GPS Accuracy (±m)"
                  value={config.showAccuracy}
                  onValueChange={(v) => onChange({ showAccuracy: v })}
                />
                <ToggleRow
                  label="Weather"
                  value={config.showWeather}
                  onValueChange={(v) => onChange({ showWeather: v })}
                />
                <ToggleRow
                  label="Verify Code (ID-XXXXXX)"
                  sublabel="Unique proof hash for each photo"
                  value={config.showVerifyCode}
                  onValueChange={(v) => onChange({ showVerifyCode: v })}
                  last
                />
              </View>

              {/* Collapsible GPS Units & Manual Overrides */}
              <CollapsibleCard
                title="GPS Units & Manual Text"
                subtitle="Decimal/DMS, m/ft, km/h, °C/°F & custom address"
                open={openGpsOptions}
                onToggle={() => setOpenGpsOptions((v) => !v)}
              >
                <SegmentGroup
                  label="Coordinate Format"
                  options={[
                    ['decimal', 'Decimal'],
                    ['dms', 'DMS'],
                  ]}
                  value={config.coordFormat}
                  onSelect={(v) => onChange({ coordFormat: v as CoordinateFormat })}
                />
                <View style={styles.segRow}>
                  {(['m', 'ft'] as AltitudeUnit[]).map((u) => (
                    <Pressable
                      key={u}
                      onPress={() => onChange({ altitudeUnit: u })}
                      style={[styles.segBtn, config.altitudeUnit === u && styles.segBtnActive]}
                    >
                      <Text style={[styles.segText, config.altitudeUnit === u && styles.segTextActive]}>
                        {u.toUpperCase()}
                      </Text>
                    </Pressable>
                  ))}
                  {(['kmh', 'mph', 'ms'] as SpeedUnit[]).map((u) => (
                    <Pressable
                      key={u}
                      onPress={() => onChange({ speedUnit: u })}
                      style={[styles.segBtn, config.speedUnit === u && styles.segBtnActive]}
                    >
                      <Text style={[styles.segText, config.speedUnit === u && styles.segTextActive]}>
                        {u === 'kmh' ? 'km/h' : u === 'mph' ? 'mph' : 'm/s'}
                      </Text>
                    </Pressable>
                  ))}
                  {(['c', 'f'] as TempUnit[]).map((u) => (
                    <Pressable
                      key={u}
                      onPress={() => onChange({ weatherUnit: u })}
                      style={[styles.segBtn, config.weatherUnit === u && styles.segBtnActive]}
                    >
                      <Text style={[styles.segText, config.weatherUnit === u && styles.segTextActive]}>
                        °{u.toUpperCase()}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={[styles.microLabel, { marginTop: 10 }]}>
                  Manual Address (leave blank for automatic GPS)
                </Text>
                <TextInput
                  style={styles.input}
                  value={config.customAddress}
                  onChangeText={(t) => onChange({ customAddress: t })}
                  placeholder="Override address..."
                  placeholderTextColor={COLORS.textMuted}
                />
                <Text style={[styles.microLabel, { marginTop: 8 }]}>
                  Manual Coordinates (leave blank for automatic GPS)
                </Text>
                <TextInput
                  style={styles.input}
                  value={config.customCoordinates}
                  onChangeText={(t) => onChange({ customCoordinates: t })}
                  placeholder="Override lat/lon..."
                  placeholderTextColor={COLORS.textMuted}
                />
              </CollapsibleCard>

              {/* Collapsible Work / Site / Inspection Fields */}
              <CollapsibleCard
                title="Site, Asset, Reading & Notes"
                subtitle="Project name, Bay/Tower ID, PTW, Meter reading, Employee ID"
                open={openExtraFields}
                onToggle={() => setOpenExtraFields((v) => !v)}
              >
                {onStartScan && (
                  <Pressable onPress={onStartScan} style={styles.primaryBtn}>
                    <Ionicons name="qr-code-outline" size={16} color={COLORS.black} />
                    <Text style={styles.primaryBtnText}>Scan Asset QR / Barcode</Text>
                  </Pressable>
                )}

                <ToggleRow
                  label="Site / Project Name"
                  value={config.showProjectName}
                  onValueChange={(v) => onChange({ showProjectName: v })}
                  compact
                />
                {config.showProjectName && (
                  <TextInput
                    style={[styles.input, { marginBottom: 8 }]}
                    value={config.projectName}
                    onChangeText={(t) => onChange({ projectName: t })}
                    placeholder="e.g. 765/400kV Substation Mataur"
                    placeholderTextColor={COLORS.textMuted}
                  />
                )}

                <ToggleRow
                  label="Asset / Bay / Tower ID"
                  value={config.showAssetTag}
                  onValueChange={(v) => onChange({ showAssetTag: v })}
                  compact
                />
                {config.showAssetTag && (
                  <View style={[styles.rowInputs, { marginBottom: 8 }]}>
                    <TextInput
                      style={[styles.input, { flex: 0.35 }]}
                      value={config.assetPrefix}
                      onChangeText={(t) => onChange({ assetPrefix: t })}
                      placeholder="BAY"
                      placeholderTextColor={COLORS.textMuted}
                    />
                    <TextInput
                      style={[styles.input, { flex: 0.65 }]}
                      value={config.assetTag}
                      onChangeText={(t) => onChange({ assetTag: t })}
                      placeholder="400kV ICT-1"
                      placeholderTextColor={COLORS.textMuted}
                    />
                  </View>
                )}

                <ToggleRow
                  label="PTW / Permit Number"
                  value={config.showPtwNumber}
                  onValueChange={(v) => onChange({ showPtwNumber: v })}
                  compact
                />
                {config.showPtwNumber && (
                  <TextInput
                    style={[styles.input, { marginBottom: 8 }]}
                    value={config.ptwNumber}
                    onChangeText={(t) => onChange({ ptwNumber: t })}
                    placeholder="e.g. PTW-2026-401"
                    placeholderTextColor={COLORS.textMuted}
                  />
                )}

                <ToggleRow
                  label="Meter / Gauge Reading"
                  value={config.showReadings}
                  onValueChange={(v) => onChange({ showReadings: v })}
                  compact
                />
                {config.showReadings && (
                  <View style={{ marginBottom: 8, gap: 6 }}>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        {READING_PRESETS.map((r) => (
                          <Pressable
                            key={r.label}
                            onPress={() => onChange({ readingLabel: r.label })}
                            style={[
                              styles.chipSmall,
                              config.readingLabel === r.label && styles.chipActive,
                            ]}
                          >
                            <Text style={styles.chipSmallText}>{r.label}</Text>
                          </Pressable>
                        ))}
                      </View>
                    </ScrollView>
                    <View style={styles.rowInputs}>
                      <TextInput
                        style={[styles.input, { flex: 0.36 }]}
                        value={config.readingLabel}
                        onChangeText={(t) => onChange({ readingLabel: t })}
                        placeholder="SF6"
                        placeholderTextColor={COLORS.textMuted}
                      />
                      <TextInput
                        style={[styles.input, { flex: 0.64 }]}
                        value={config.readingValue}
                        onChangeText={(t) => onChange({ readingValue: t })}
                        placeholder="6.4 bar"
                        placeholderTextColor={COLORS.textMuted}
                      />
                    </View>
                  </View>
                )}

                <ToggleRow
                  label="Inspector / Employee ID"
                  value={config.showInspector}
                  onValueChange={(v) => onChange({ showInspector: v })}
                  compact
                />
                {config.showInspector && (
                  <View style={[styles.rowInputs, { marginBottom: 8 }]}>
                    <TextInput
                      style={[styles.input, { flex: 0.34 }]}
                      value={config.inspectorPrefix}
                      onChangeText={(t) => onChange({ inspectorPrefix: t })}
                      placeholder="EMP"
                      placeholderTextColor={COLORS.textMuted}
                    />
                    <TextInput
                      style={[styles.input, { flex: 0.66 }]}
                      value={config.inspectorName}
                      onChangeText={(t) => onChange({ inspectorName: t })}
                      placeholder="Name / ID"
                      placeholderTextColor={COLORS.textMuted}
                    />
                  </View>
                )}

                <SegmentGroup
                  label="Inspection Status"
                  options={[
                    ['none', 'Off'],
                    ['ok', 'OK'],
                    ['minor', 'CAT-III'],
                    ['major', 'CAT-II'],
                    ['critical', 'CAT-I'],
                  ]}
                  value={config.defectStatus}
                  onSelect={(v) => onChange({ defectStatus: v as DefectStatusId })}
                />
                <SegmentGroup
                  label="Photo Phase"
                  options={[
                    ['none', 'Off'],
                    ['before', 'Before'],
                    ['after', 'After'],
                    ['defect', 'Defect'],
                    ['reading', 'Meter'],
                  ]}
                  value={config.photoPhase}
                  onSelect={(v) => onChange({ photoPhase: v as PhotoPhaseId })}
                />

                <ToggleRow
                  label="Custom Note Line"
                  value={config.showCustomText}
                  onValueChange={(v) => onChange({ showCustomText: v })}
                  compact
                />
                {config.showCustomText && (
                  <TextInput
                    style={[styles.input, { minHeight: 60, textAlignVertical: 'top', marginBottom: 8 }]}
                    value={config.customText}
                    onChangeText={(t) => onChange({ customText: t })}
                    placeholder="Type any remark or note..."
                    placeholderTextColor={COLORS.textMuted}
                    multiline
                  />
                )}

                <ToggleRow
                  label="Bottom Footer Line"
                  value={config.showExtraFooter}
                  onValueChange={(v) => onChange({ showExtraFooter: v })}
                  compact
                  last={!config.showExtraFooter}
                />
                {config.showExtraFooter && (
                  <TextInput
                    style={[styles.input, { marginTop: 4 }]}
                    value={config.extraFooterText}
                    onChangeText={(t) => onChange({ extraFooterText: t })}
                    placeholder="e.g. Official Audit Record"
                    placeholderTextColor={COLORS.textMuted}
                  />
                )}
              </CollapsibleCard>

              {/* Collapsible Line Order */}
              <CollapsibleCard
                title="Reorder Lines"
                subtitle="Move any line up or down in the stamp box"
                open={openRowOrder}
                onToggle={() => setOpenRowOrder((v) => !v)}
              >
                {(Array.isArray(config.rowOrder) && config.rowOrder.length > 0
                  ? config.rowOrder
                  : [...DEFAULT_ROW_ORDER]
                ).map((rowId, idx, arr) => {
                  const move = (dir: -1 | 1) => {
                    const target = idx + dir;
                    if (target < 0 || target >= arr.length) return;
                    const next = [...arr];
                    const [moved] = next.splice(idx, 1);
                    next.splice(target, 0, moved);
                    onChange({ rowOrder: next });
                  };
                  return (
                    <View key={rowId} style={styles.orderRow}>
                      <Text style={styles.orderIdx}>{idx + 1}</Text>
                      <View style={{ flex: 1 }}>
                        <Text numberOfLines={1} style={styles.orderTitle}>
                          {ROW_LABELS[rowId]}
                        </Text>
                        <Text numberOfLines={1} style={styles.orderSub}>
                          {renderRowPreview(rowId)}
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => move(-1)}
                        disabled={idx === 0}
                        style={[styles.orderBtn, idx === 0 && { opacity: 0.3 }]}
                      >
                        <Ionicons name="arrow-up" size={14} color={COLORS.textPrimary} />
                      </Pressable>
                      <Pressable
                        onPress={() => move(1)}
                        disabled={idx === arr.length - 1}
                        style={[styles.orderBtn, idx === arr.length - 1 && { opacity: 0.3 }]}
                      >
                        <Ionicons name="arrow-down" size={14} color={COLORS.textPrimary} />
                      </Pressable>
                    </View>
                  );
                })}
                <Pressable
                  onPress={() => onChange({ rowOrder: [...DEFAULT_ROW_ORDER] })}
                  style={[styles.outlineBtn, { alignSelf: 'flex-start', marginTop: 10 }]}
                >
                  <Text style={styles.outlineBtnText}>Reset Default Order</Text>
                </Pressable>
              </CollapsibleCard>

              {/* Collapsible Saved Profiles */}
              <CollapsibleCard
                title="Saved Setups"
                subtitle="Save & reuse favorite settings with 1 tap"
                open={openProfiles}
                onToggle={() => setOpenProfiles((v) => !v)}
              >
                <View style={styles.rowInputs}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    value={profileName}
                    onChangeText={setProfileName}
                    placeholder="e.g. Mataur 765kV"
                    placeholderTextColor={COLORS.textMuted}
                    maxLength={28}
                  />
                  <Pressable onPress={handleSaveProfile} style={styles.saveSmallBtn}>
                    <Text style={styles.saveSmallBtnText}>Save</Text>
                  </Pressable>
                </View>
                {profiles.map((p) => (
                  <View key={p.id} style={styles.profileRow}>
                    <Pressable onPress={() => onChange(p.config)} style={{ flex: 1 }}>
                      <Text style={styles.rowLabel}>{p.name}</Text>
                      <Text style={styles.rowSublabel}>Tap to apply</Text>
                    </Pressable>
                    <Pressable onPress={() => handleDeleteProfile(p.id)} hitSlop={8}>
                      <Ionicons name="trash-outline" size={18} color={COLORS.error} />
                    </Pressable>
                  </View>
                ))}
              </CollapsibleCard>
            </View>
          )}

          {/* ================= TAB 3: LOGO & MAP ================= */}
          {activeTab === 'EXTRAS' && (
            <View style={styles.tabStack}>
              {/* Corner Logo */}
              <SectionHeader title="Corner Logo (Transparent — No Background)" />
              <View style={styles.cardPad}>
                <ToggleRow
                  label="Show Corner Logo"
                  sublabel="Floats directly on the photo with no box behind it"
                  value={config.showCornerLogo}
                  onValueChange={(v) => onChange({ showCornerLogo: v })}
                  compact
                  last={!config.showCornerLogo}
                />
                {config.showCornerLogo && (
                  <View style={{ marginTop: 10 }}>
                    <SegmentGroup
                      label="Which Logo"
                      options={[
                        ['emblem', 'Emblem'],
                        ['banner', 'Wordmark'],
                        ['custom', 'My Logo'],
                      ]}
                      value={config.cornerLogoSource}
                      onSelect={(v) => {
                        const src = v as CornerLogoSource;
                        onChange({ cornerLogoSource: src });
                        if (src === 'custom' && !config.logoUri) {
                          void pickLogo(true);
                        }
                      }}
                    />
                    <Pressable
                      onPress={() => void pickLogo(true)}
                      style={[styles.outlineBtn, styles.uploadBtn]}
                    >
                      <Ionicons name="cloud-upload-outline" size={16} color={COLORS.accent} />
                      <Text style={[styles.outlineBtnText, { color: COLORS.accent }]}>
                        {config.logoUri ? 'Change / Crop Custom Logo' : 'Upload & Crop My Logo'}
                      </Text>
                    </Pressable>
                    <SegmentGroup
                      label="Corner"
                      options={[
                        ['top-left', 'Top L'],
                        ['top-right', 'Top R'],
                        ['bottom-left', 'Bot L'],
                        ['bottom-right', 'Bot R'],
                      ]}
                      value={config.cornerLogoPosition}
                      onSelect={(v) => onChange({ cornerLogoPosition: v as OverlayCorner })}
                    />
                    <SegmentGroup
                      label="Size"
                      options={[
                        ['sm', 'Small'],
                        ['md', 'Medium'],
                        ['lg', 'Large'],
                      ]}
                      value={config.cornerLogoSize}
                      onSelect={(v) => onChange({ cornerLogoSize: v as LogoSize })}
                    />
                    <StudioSlider
                      label="Logo Visibility"
                      value={config.cornerLogoOpacity}
                      min={0.15}
                      max={1}
                      step={0.01}
                      formatValue={(v) => `${Math.round(v * 100)}%`}
                      onChange={(v) => onChange({ cornerLogoOpacity: v })}
                    />
                  </View>
                )}
              </View>

              {/* Inline Logo inside Stamp Box */}
              <SectionHeader title="Logo Inside Stamp Box" />
              <View style={styles.cardPad}>
                {config.logoUri ? (
                  <View>
                    <View style={styles.logoRow}>
                      <Image
                        source={{ uri: config.logoUri }}
                        style={styles.logoThumb}
                        resizeMode="contain"
                      />
                      <View style={{ flex: 1, marginLeft: 12 }}>
                        <Text style={styles.rowLabel}>Custom Logo Ready</Text>
                        <View style={[styles.segRow, { marginTop: 6 }]}>
                          {(['sm', 'md', 'lg'] as LogoSize[]).map((sz) => (
                            <Pressable
                              key={sz}
                              onPress={() => onChange({ logoSize: sz })}
                              style={[styles.segBtn, config.logoSize === sz && styles.segBtnActive]}
                            >
                              <Text
                                style={[
                                  styles.segText,
                                  config.logoSize === sz && styles.segTextActive,
                                ]}
                              >
                                {sz === 'sm' ? 'S' : sz === 'md' ? 'M' : 'L'}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                      </View>
                      <Pressable onPress={() => onChange({ logoUri: null })} hitSlop={8}>
                        <Ionicons name="trash-outline" size={20} color={COLORS.error} />
                      </Pressable>
                    </View>
                    <View style={{ marginTop: 8 }}>
                      <StudioSlider
                        label="Logo Visibility"
                        value={config.logoOpacity}
                        min={0.15}
                        max={1}
                        step={0.01}
                        formatValue={(v) => `${Math.round(v * 100)}%`}
                        onChange={(v) => onChange({ logoOpacity: v })}
                      />
                    </View>
                  </View>
                ) : (
                  <Pressable onPress={() => void pickLogo(false)} style={styles.uploadEmpty}>
                    <Ionicons name="add-circle-outline" size={20} color={COLORS.accent} />
                    <Text style={styles.uploadEmptyText}>Upload PNG / JPG Logo</Text>
                  </Pressable>
                )}
              </View>

              {/* Mini Map */}
              <SectionHeader title="Mini Map Overlay" />
              <View style={styles.cardPad}>
                <ToggleRow
                  label="Show Mini Map"
                  sublabel="Shows live street/topo map pin on photo"
                  value={config.showMiniMap}
                  onValueChange={(v) => onChange({ showMiniMap: v })}
                  compact
                  last={!config.showMiniMap}
                />
                {config.showMiniMap && (
                  <View style={{ marginTop: 10 }}>
                    <SegmentGroup
                      label="Map Style"
                      options={[
                        ['standard', 'Street'],
                        ['topo', 'Topo'],
                        ['mono', 'Dark'],
                      ]}
                      value={config.mapStyle}
                      onSelect={(v) => onChange({ mapStyle: v as MapStyleId })}
                    />
                    <SegmentGroup
                      label="Corner"
                      options={[
                        ['top-left', 'Top L'],
                        ['top-right', 'Top R'],
                        ['bottom-left', 'Bot L'],
                        ['bottom-right', 'Bot R'],
                      ]}
                      value={config.mapPosition}
                      onSelect={(v) => onChange({ mapPosition: v as OverlayCorner })}
                    />
                    <SegmentGroup
                      label="Size"
                      options={[
                        ['sm', 'Small'],
                        ['md', 'Medium'],
                        ['lg', 'Large'],
                      ]}
                      value={config.mapSize}
                      onSelect={(v) => onChange({ mapSize: v as LogoSize })}
                    />
                    <SegmentGroup
                      label="Zoom"
                      options={[
                        ['13', '13'],
                        ['15', '15'],
                        ['16', '16'],
                        ['17', '17'],
                        ['18', '18'],
                      ]}
                      value={String(config.mapZoom)}
                      onSelect={(v) => onChange({ mapZoom: Number(v) })}
                    />
                  </View>
                )}
              </View>

              {/* Compass Dial */}
              <SectionHeader title="Compass Dial Overlay" />
              <View style={styles.cardPad}>
                <ToggleRow
                  label="Show Compass Dial"
                  sublabel="Follows your All Text Color automatically"
                  value={config.showCompassDial}
                  onValueChange={(v) => onChange({ showCompassDial: v })}
                  compact
                  last={!config.showCompassDial}
                />
                {config.showCompassDial && (
                  <View style={{ marginTop: 10 }}>
                    <SegmentGroup
                      label="Corner"
                      options={[
                        ['top-left', 'Top L'],
                        ['top-right', 'Top R'],
                        ['bottom-left', 'Bot L'],
                        ['bottom-right', 'Bot R'],
                      ]}
                      value={config.compassPosition}
                      onSelect={(v) => onChange({ compassPosition: v as OverlayCorner })}
                    />
                    <SegmentGroup
                      label="Size"
                      options={[
                        ['sm', 'Small'],
                        ['md', 'Medium'],
                        ['lg', 'Large'],
                      ]}
                      value={config.compassSize}
                      onSelect={(v) => onChange({ compassSize: v as LogoSize })}
                    />
                  </View>
                )}
              </View>
            </View>
          )}

          {/* ================= TAB 4: CAMERA & SAVING ================= */}
          {activeTab === 'CAMERA' && (
            <View style={styles.tabStack}>
              <SectionHeader title="Photo Quality & Saving" />
              <View style={styles.cardPad}>
                <SegmentGroup
                  label="Export Sharpness"
                  options={[
                    ['high', '2048 px'],
                    ['max', '3000 px'],
                    ['ultra', '3840 px'],
                  ]}
                  value={config.exportResolution}
                  onSelect={(v) => onChange({ exportResolution: v as ExportResolutionId })}
                />
                <SegmentGroup
                  label="Photo Shape"
                  options={[
                    ['4:3', '4:3'],
                    ['16:9', '16:9'],
                    ['1:1', '1:1'],
                  ]}
                  value={config.aspectRatio}
                  onSelect={(v) => onChange({ aspectRatio: v as CameraAspectRatio })}
                />
                <SegmentGroup
                  label="Self-Timer"
                  options={[
                    ['0', 'Off'],
                    ['3', '3s'],
                    ['5', '5s'],
                    ['10', '10s'],
                  ]}
                  value={String(config.timerSeconds)}
                  onSelect={(v) => onChange({ timerSeconds: Number(v) as TimerSeconds })}
                />
                <ToggleRow
                  label="Auto-Save to Phone Gallery"
                  value={config.autoSave}
                  onValueChange={(v) => onChange({ autoSave: v })}
                  compact
                />
                <ToggleRow
                  label="Save GPS Inside Photo (EXIF)"
                  value={config.embedExif}
                  onValueChange={(v) => onChange({ embedExif: v })}
                  compact
                />
                <ToggleRow
                  label="Mirror Front Camera"
                  value={config.mirrorFront}
                  onValueChange={(v) => onChange({ mirrorFront: v })}
                  compact
                />
                <ToggleRow
                  label="Shutter Sound"
                  value={config.shutterSound}
                  onValueChange={(v) => onChange({ shutterSound: v })}
                  compact
                />
                <ToggleRow
                  label="Warn if GPS Not Ready"
                  value={config.waitForGps}
                  onValueChange={(v) => onChange({ waitForGps: v })}
                  compact
                />
                <ToggleRow
                  label="Mute Video Audio"
                  value={config.muteVideo}
                  onValueChange={(v) => onChange({ muteVideo: v })}
                  compact
                  last
                />
              </View>

              <SectionHeader title="Photo Look & Frame" />
              <View style={styles.cardPad}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ marginBottom: 10 }}
                >
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {PHOTO_LOOKS.map((look) => {
                      const active = config.photoLook === look.id;
                      return (
                        <Pressable
                          key={look.id}
                          onPress={() => onChange({ photoLook: look.id as PhotoLookId })}
                          style={[styles.chipSmall, active && styles.chipActive]}
                        >
                          <Text style={[styles.chipSmallText, active && { color: COLORS.accent }]}>
                            {look.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </ScrollView>
                <SegmentGroup
                  label="Border Frame Around Photo"
                  options={[
                    ['none', 'None'],
                    ['black', 'Black'],
                    ['white', 'White'],
                  ]}
                  value={config.signatureFrame}
                  onSelect={(v) => onChange({ signatureFrame: v as SignatureFrameId })}
                />
                <SegmentGroup
                  label="Battery Saver Brightness"
                  options={[
                    ['0.01', '1%'],
                    ['0.04', '4%'],
                    ['0.15', '15%'],
                    ['0.3', '30%'],
                  ]}
                  value={String(config.saverBrightness)}
                  onSelect={(v) => onChange({ saverBrightness: Number(v) })}
                />
              </View>

              {/* Collapsible Camera Screen Buttons */}
              <CollapsibleCard
                title="Show / Hide Camera Buttons"
                subtitle="Grid, level line, flash, torch, zoom, timer & more"
                open={openCamButtons}
                onToggle={() => setOpenCamButtons((v) => !v)}
              >
                <ToggleRow label="Flash Button" value={config.showFlashBtn} onValueChange={(v) => onChange({ showFlashBtn: v })} compact />
                <ToggleRow label="Torch Button" value={config.showTorchBtn} onValueChange={(v) => onChange({ showTorchBtn: v })} compact />
                <ToggleRow label="Battery Saver Button" value={config.showSaverBtn} onValueChange={(v) => onChange({ showSaverBtn: v })} compact />
                <ToggleRow label="GPS Status Pill" value={config.showGpsPill} onValueChange={(v) => onChange({ showGpsPill: v })} compact />
                <ToggleRow label="Grid Lines" value={config.showGrid} onValueChange={(v) => onChange({ showGrid: v })} compact />
                <ToggleRow label="Horizon Level Line" value={config.showLevelLine} onValueChange={(v) => onChange({ showLevelLine: v })} compact />
                <ToggleRow label="Presets Bar" value={config.showPresetsBar} onValueChange={(v) => onChange({ showPresetsBar: v })} compact />
                <ToggleRow label="Zoom Buttons (1× 2× 3× 5×)" value={config.showZoomBar} onValueChange={(v) => onChange({ showZoomBar: v })} compact />
                <ToggleRow label="Timer Button" value={config.showTimerBtn} onValueChange={(v) => onChange({ showTimerBtn: v })} compact />
                <ToggleRow label="Gallery Button" value={config.showGalleryBtn} onValueChange={(v) => onChange({ showGalleryBtn: v })} compact />
                <ToggleRow label="Flip Camera Button" value={config.showFlipBtn} onValueChange={(v) => onChange({ showFlipBtn: v })} compact last />
              </CollapsibleCard>

              <View style={styles.card}>
                <Pressable
                  onPress={() => setAboutOpen(true)}
                  style={[styles.toggleRow, { borderBottomWidth: 0 }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowLabel}>About GridProof</Text>
                    <Text style={styles.rowSublabel}>Creator info, version &amp; feedback</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={COLORS.textSecondary} />
                </Pressable>
              </View>
            </View>
          )}
        </ScrollView>

        {aboutOpen && (
          <AboutModal visible={aboutOpen} onClose={() => setAboutOpen(false)} />
        )}
        {colorPickerTarget !== null && (
          <ColorPickerModal
            visible
            mode={
              colorPickerTarget === 'background'
                ? 'background'
                : colorPickerTarget === 'ink' || colorPickerTarget === 'tag'
                  ? 'ink'
                  : 'accent'
            }
            title={
              colorPickerTarget === 'ink'
                ? 'All Text Color'
                : colorPickerTarget === 'background'
                  ? 'Box Background Color'
                  : colorPickerTarget === 'border'
                    ? 'Box Border Color'
                    : colorPickerTarget === 'tag'
                      ? 'Top Label Color'
                      : colorPickerTarget === 'divider'
                        ? 'Separator Line Color'
                        : 'Side Bar Color'
            }
            initialColor={
              colorPickerTarget === 'ink'
                ? config.textColor
                : colorPickerTarget === 'background'
                  ? activeBgHex
                  : colorPickerTarget === 'border'
                    ? (config.borderColorHex ?? config.accentColor)
                    : colorPickerTarget === 'tag'
                      ? (config.tagColorHex ?? config.textColor)
                      : colorPickerTarget === 'divider'
                        ? (config.dividerColorHex ?? config.textColor)
                        : config.accentColor
            }
            defaultColor={
              colorPickerTarget === 'ink'
                ? '#F5F5F7'
                : colorPickerTarget === 'background'
                  ? '#000000'
                  : colorPickerTarget === 'border'
                    ? '#FFFFFF'
                    : colorPickerTarget === 'tag'
                      ? config.textColor
                      : colorPickerTarget === 'divider'
                        ? config.textColor
                        : '#F5A524'
            }
            recentColors={config.recentColors}
            onApply={handleApplyPickedColor}
            onClose={() => setColorPickerTarget(null)}
          />
        )}
      </View>
    </Modal>
  );
};

/* ---------- Clean Reusable UI Primitives ---------- */

const SectionHeader: React.FC<{ title: string; badge?: string }> = ({ title, badge }) => (
  <View style={styles.sectionHeaderRow}>
    <Text style={styles.sectionHeaderTitle}>{title}</Text>
    {badge ? <Text style={styles.sectionHeaderBadge}>{badge}</Text> : null}
  </View>
);

const CollapsibleCard: React.FC<{
  title: string;
  subtitle: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}> = ({ title, subtitle, open, onToggle, children }) => (
  <View style={styles.collapsibleCard}>
    <Pressable onPress={onToggle} style={styles.collapsibleHead}>
      <View style={{ flex: 1 }}>
        <Text style={styles.collapsibleTitle}>{title}</Text>
        <Text style={styles.collapsibleSub}>{subtitle}</Text>
      </View>
      <Ionicons
        name={open ? 'chevron-up' : 'chevron-down'}
        size={18}
        color={open ? COLORS.accent : COLORS.textSecondary}
      />
    </Pressable>
    {open && <View style={styles.collapsibleBody}>{children}</View>}
  </View>
);

const SegmentGroup: React.FC<{
  label: string;
  options: readonly [string, string][];
  value: string;
  onSelect: (val: string) => void;
}> = ({ label, options, value, onSelect }) => (
  <View style={{ marginBottom: 10 }}>
    <Text style={styles.microLabel}>{label}</Text>
    <View style={styles.segRow}>
      {options.map(([optVal, optLabel]) => {
        const active = value === optVal;
        return (
          <Pressable
            key={optVal}
            onPress={() => onSelect(optVal)}
            style={[styles.segBtn, active && styles.segBtnActive]}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.78}
              style={[styles.segText, active && styles.segTextActive]}
            >
              {optLabel}
            </Text>
          </Pressable>
        );
      })}
    </View>
  </View>
);

const ToggleRow: React.FC<{
  label: string;
  sublabel?: string;
  value: boolean;
  onValueChange: (val: boolean) => void;
  last?: boolean;
  compact?: boolean;
}> = ({ label, sublabel, value, onValueChange, last = false, compact = false }) => (
  <View
    style={[
      styles.toggleRow,
      compact && { paddingHorizontal: 0, paddingVertical: 8 },
      last && { borderBottomWidth: 0 },
    ]}
  >
    <View style={{ flex: 1, paddingRight: 10 }}>
      <Text style={styles.rowLabel}>{label}</Text>
      {sublabel ? <Text style={styles.rowSublabel}>{sublabel}</Text> : null}
    </View>
    <Switch
      value={value}
      onValueChange={onValueChange}
      trackColor={{ false: '#2C2C32', true: 'rgba(245,165,36,0.52)' }}
      thumbColor={value ? COLORS.accent : '#A0A0A8'}
    />
  </View>
);

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#0A0A0D',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 10,
    backgroundColor: '#101014',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  title: {
    fontFamily: FONTS.sansMedium,
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  subtitle: {
    fontFamily: FONTS.sans,
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#191B22',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  resetText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  doneBtn: {
    paddingVertical: 7,
    paddingHorizontal: 16,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.accent,
  },
  doneText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.black,
  },
  previewStage: {
    height: 196,
    marginHorizontal: 14,
    marginTop: 10,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#1A1C22',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    position: 'relative',
  },
  previewBackdropLines: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  previewGridV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  previewGridH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  previewBadge: {
    position: 'absolute',
    top: 8,
    alignSelf: 'center',
    fontFamily: FONTS.mono,
    fontSize: 8.5,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: 'rgba(255,255,255,0.5)',
    backgroundColor: 'rgba(0,0,0,0.42)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 99,
    overflow: 'hidden',
  },
  tabBar: {
    flexDirection: 'row',
    gap: 5,
    marginHorizontal: 14,
    marginTop: 10,
    marginBottom: 6,
    padding: 4,
    borderRadius: 14,
    backgroundColor: '#14151B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  tabItem: {
    flex: 1,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 8,
    borderRadius: 10,
  },
  tabItemActive: {
    backgroundColor: COLORS.accent,
  },
  tabText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  tabTextActive: {
    color: COLORS.black,
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    paddingHorizontal: 14,
    paddingTop: 6,
  },
  tabStack: {
    gap: 8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    marginHorizontal: 4,
  },
  sectionHeaderTitle: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  sectionHeaderBadge: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.accent,
  },
  card: {
    borderRadius: 16,
    backgroundColor: '#14151B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    overflow: 'hidden',
  },
  cardPad: {
    borderRadius: 16,
    backgroundColor: '#14151B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    padding: 14,
  },
  collapsibleCard: {
    borderRadius: 16,
    backgroundColor: '#14151B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
    overflow: 'hidden',
    marginTop: 4,
  },
  collapsibleHead: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 10,
  },
  collapsibleTitle: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  collapsibleSub: {
    fontFamily: FONTS.sans,
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  collapsibleBody: {
    paddingHorizontal: 14,
    paddingBottom: 14,
    paddingTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  layoutGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  layoutCard: {
    width: '48.7%',
    padding: 11,
    borderRadius: 14,
    backgroundColor: '#14151B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  layoutCardActive: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  wireFrame: {
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: '#0D0E13',
    padding: 5,
    justifyContent: 'flex-end',
    marginBottom: 7,
  },
  wireCardBox: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '68%',
    paddingVertical: 4,
    paddingHorizontal: 4,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.14)',
    gap: 4,
  },
  wireBar: {
    width: 2.5,
    height: 14,
    borderRadius: 1,
  },
  wireLineWrap: {
    flex: 1,
    gap: 3,
  },
  wireLine: {
    height: 3,
    borderRadius: 1.5,
    backgroundColor: 'rgba(255,255,255,0.85)',
  },
  wireFullBar: {
    width: '100%',
    height: 12,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.18)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 5,
  },
  wireMinimal: {
    gap: 3,
    paddingHorizontal: 2,
  },
  layoutCardTitle: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  layoutCardSub: {
    fontFamily: FONTS.sans,
    fontSize: 10,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  styleCardRow: {
    flexDirection: 'row',
    gap: 8,
  },
  styleChoiceCard: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 6,
    borderRadius: 14,
    backgroundColor: '#14151B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    gap: 3,
  },
  styleChoiceCardActive: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  styleChoiceTitle: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  styleChoiceSub: {
    fontFamily: FONTS.sans,
    fontSize: 9.5,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  positionWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  posGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: 156,
    gap: 6,
  },
  posCell: {
    width: 48,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: '#0E0F14',
    alignItems: 'center',
    justifyContent: 'center',
  },
  posCellEmpty: {
    width: 48,
    height: 34,
  },
  posCellActive: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.accentDim,
  },
  posDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.textMuted,
  },
  posDotActive: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: COLORS.accent,
  },
  posHelperTitle: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  posHelperSub: {
    fontFamily: FONTS.sans,
    fontSize: 11.5,
    lineHeight: 16,
    color: COLORS.textSecondary,
  },
  colorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  colorTitle: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  colorSub: {
    fontFamily: FONTS.sans,
    fontSize: 10.5,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  hexPill: {
    fontFamily: FONTS.mono,
    fontSize: 9.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
    backgroundColor: '#0E0F14',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  autoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: COLORS.accentDim,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
  },
  autoBtnText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.accent,
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
  swatchRing: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchRingActive: {
    borderColor: COLORS.accent,
  },
  swatchDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  anyColorBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 11,
    borderRadius: 17,
    backgroundColor: '#0E0F14',
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
  },
  anyColorText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.accent,
  },
  rainbowCircle: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  wideColorBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#0E0F14',
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
  },
  wideColorText: {
    flex: 1,
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.accent,
  },
  miniPreviewChip: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  dividerHair: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.10)',
    marginVertical: 13,
  },
  inlineDividerPad: {
    marginTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  microLabel: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginBottom: 5,
  },
  segRow: {
    flexDirection: 'row',
    gap: 5,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 4,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    backgroundColor: '#0E0F14',
    alignItems: 'center',
  },
  segBtnActive: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.accentDim,
  },
  segText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  segTextActive: {
    color: COLORS.accent,
    fontWeight: '700',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  rowLabel: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13.5,
    fontWeight: '500',
    color: COLORS.textPrimary,
  },
  rowSublabel: {
    fontFamily: FONTS.sans,
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  timePreviewBox: {
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#0E0F14',
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
    alignItems: 'center',
    marginBottom: 6,
  },
  timePreviewText: {
    fontFamily: FONTS.mono,
    fontSize: 14.5,
    fontWeight: '700',
    color: COLORS.accent,
    fontVariant: ['tabular-nums'],
  },
  twoColGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  dateChip: {
    width: '48.8%',
    paddingVertical: 9,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    backgroundColor: '#0E0F14',
    alignItems: 'center',
  },
  dateChipActive: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.accentDim,
  },
  dateChipText: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: '#14151B',
  },
  chipSmall: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: '#0E0F14',
  },
  chipActive: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.accentDim,
  },
  chipText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  chipSmallText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  rowInputs: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: '#0E0F14',
    paddingHorizontal: 12,
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: COLORS.textPrimary,
  },
  outlineBtn: {
    height: 40,
    paddingHorizontal: 13,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: '#0E0F14',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  outlineBtnText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  uploadBtn: {
    marginBottom: 10,
    borderColor: COLORS.accentBorder,
    backgroundColor: COLORS.accentDim,
  },
  primaryBtn: {
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 8,
  },
  primaryBtnText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.black,
  },
  saveSmallBtn: {
    height: 42,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveSmallBtnText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.black,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 10,
    marginTop: 8,
    borderRadius: 10,
    backgroundColor: '#0E0F14',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  orderIdx: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.accent,
    width: 20,
  },
  orderTitle: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  orderSub: {
    fontFamily: FONTS.sans,
    fontSize: 10.5,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  orderBtn: {
    width: 30,
    height: 28,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: '#0E0F14',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  logoThumb: {
    width: 48,
    height: 48,
    borderRadius: 8,
    backgroundColor: '#0E0F14',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  uploadEmpty: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
  },
  uploadEmptyText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.accent,
  },
});
