import React, { useEffect, useMemo, useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { COLORS, FONTS, RADII } from '../theme/tokens';
import {
  ACCENT_SWATCHES,
  BG_COLORS,
  DEFAULT_ROW_ORDER,
  INK_SWATCHES,
  PHOTO_LOOKS,
  type AltitudeUnit,
  type BgColorId,
  type BorderStyleId,
  type CameraAspectRatio,
  type CornerLogoSource,
  type CornerPreset,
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
  type TimerSeconds,
  type WatermarkConfig,
  type WatermarkPosition,
  type WatermarkTemplate,
} from '../types/watermark';
import {
  computeVerifyCode,
  formatAltitude,
  formatCoordinates,
  formatHeading,
  formatSpeed,
  formatTimestamp,
  TIMESTAMP_FORMATS,
} from '../utils/formats';
import { formatWeather } from '../hooks/useWeather';
import { loadProfiles, saveProfiles, type SavedProfile } from '../utils/storage';
import { AboutModal } from './AboutModal';
import { showAlert } from './AppAlert';
import { WatermarkOverlay } from './WatermarkOverlay';

type SettingsTab = 'LAYERS' | 'TIME' | 'DATA' | 'STYLE' | 'MARK' | 'OPTICS';
type FormatFilter = 'ALL' | 'ISO' | 'Numeric' | 'Editorial' | 'Compact';

interface SettingsSheetProps {
  visible: boolean;
  config: WatermarkConfig;
  telemetry: TelemetrySnapshot;
  onChange: (patch: Partial<WatermarkConfig>) => void;
  onStartScan?: () => void;
  onClose: () => void;
  onReset: () => void;
}

const TABS: readonly SettingsTab[] = ['LAYERS', 'TIME', 'DATA', 'STYLE', 'MARK', 'OPTICS'];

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

const TEMPLATES: readonly { id: WatermarkTemplate; label: string; desc: string }[] = [
  { id: 'card', label: 'DATA CARD', desc: 'Official field plate' },
  { id: 'technical', label: 'TELEMETRY BAR', desc: 'Full-width split bar' },
  { id: 'minimal', label: 'MINIMAL', desc: 'Bare typography' },
  { id: 'classic', label: 'CLASSIC', desc: 'High-contrast clock' },
];

const QUICK_LABELS = [
  'BAY CHECK',
  'ICT CHECK',
  'TOWER PATROL',
  'IR THERMO',
  'SF6 GAUGE',
  'SAFETY AUDIT',
  'ROW CHECK',
  'O&M LOG',
  'INSPECTION',
  'VERIFIED',
  'निरीक्षण',
  'सत्यापित',
  'बे जाँच',
  'टावर गश्त',
  'सुरक्षा ऑडिट',
];

const QUICK_VOLTAGE_TAGS = ['765kV', '400kV', '220kV', '132kV', 'OPGW', 'REACTOR'];

const QUICK_EQUIPMENT_TAGS = [
  'ICT',
  'SF6 CB',
  'LA',
  'CT',
  'CVT',
  'ISOLATOR',
  'TOWER',
  'INSULATOR',
  'FOUNDATION',
  'EARTHING',
  'FOSB',
  'PTW',
  'LOTO',
  'TEMP EARTH',
  'PPE',
];

const PG_WORKFLOWS: readonly {
  id: string;
  label: string;
  patch: Partial<WatermarkConfig>;
}[] = [
  {
    id: 'substation',
    label: 'SUBSTATION O&M',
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
    label: 'TOWER PATROL',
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
    label: 'PTW / SAFETY',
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
    id: 'diag',
    label: 'IR / UV / DGA',
    patch: {
      noteLabel: 'IR THERMO',
      showNoteLabel: true,
      assetPrefix: 'BAY',
      showAssetTag: true,
      showWeather: true, // ambient temperature matters for IR delta-T logs
      showDateTime: true,
      showMilliseconds: false,
      showCoordinates: true,
      photoPhase: 'reading',
      showSequenceNumber: true,
      showWatermarkCard: true,
    },
  },
];

const ROW_LABELS: Record<StampRowId, string> = {
  header: 'Tag · Seq # · Status · Logo',
  project: 'Project / Site Name',
  asset: 'Asset ID · PTW · Employee ID',
  readings: 'Meter / Gauge Reading',
  datetime: 'Date & Time',
  divider: 'Divider Line',
  address: 'Street Address',
  coords: 'GPS Coordinates',
  meta: 'Compass · Alt · Weather · Verify ID',
  note: 'Custom Note & Emoji',
  footer: 'Extra Footer Line',
};

const READING_PRESETS: readonly { label: string; placeholder: string }[] = [
  { label: 'SF6', placeholder: 'e.g. 6.4 bar' },
  { label: 'OTI/WTI', placeholder: 'e.g. 58°C / 64°C' },
  { label: 'IR ΔT', placeholder: 'e.g. +18°C (62°C vs 44°C)' },
  { label: 'LA mA', placeholder: 'e.g. 0.82 mA · Cnt 14' },
  { label: 'LOAD', placeholder: 'e.g. 398 kV · 420 A' },
  { label: 'EARTH Ω', placeholder: 'e.g. 0.42 Ω' },
];

const SAFETY_CHIPS = [
  'PTW OK',
  'LOTO ON',
  'EARTHED',
  'PPE OK',
  'TBT DONE',
  'BARRICADED',
  'CKT-I',
  'CKT-II',
  'BUS-I',
  'BUS-II',
  'MAIN BAY',
  'TIE BAY',
];

export const SettingsSheet: React.FC<SettingsSheetProps> = ({
  visible,
  config,
  telemetry,
  onChange,
  onStartScan,
  onClose,
  onReset,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('LAYERS');
  const [formatFilter, setFormatFilter] = useState<FormatFilter>('ALL');
  const [profiles, setProfiles] = useState<SavedProfile[]>([]);
  const [profileName, setProfileName] = useState('');
  const [aboutOpen, setAboutOpen] = useState(false);
  const insets = useSafeInsets();

  useEffect(() => {
    if (visible) {
      void loadProfiles().then(setProfiles);
    }
  }, [visible]);

  const handleSaveProfile = () => {
    const clean = profileName.trim();
    if (!clean) {
      showAlert('Profile Name Required', 'Enter a short name like "Mataur 765kV" first.');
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

  const filteredFormats = useMemo(() => {
    if (formatFilter === 'ALL') return TIMESTAMP_FORMATS;
    return TIMESTAMP_FORMATS.filter((f) => f.category === formatFilter);
  }, [formatFilter]);

  const pickLogo = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        showAlert(
          'Photos Permission Required',
          'Please allow Photos access so you can select a custom logo.'
        );
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.9,
      });
      if (!result.canceled && result.assets.length > 0) {
        const pickedUri = result.assets[0].uri;
        let persistentUri = pickedUri;
        if (Platform.OS !== 'web') {
          try {
            const rawExt = pickedUri.split('?')[0].split('.').pop()?.toLowerCase() ?? 'png';
            const ext = /^[a-z0-9]{2,5}$/.test(rawExt) ? rawExt : 'png';
            const src = new File(pickedUri);
            const dest = new File(Paths.document, `custom-logo.${ext}`);
            await src.copy(dest, { overwrite: true });
            persistentUri = dest.uri;
          } catch {
            // Fall back to picker URI if copying fails
          }
        }
        onChange({ logoUri: persistentUri });
      }
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : 'Unable to pick logo image.';
      showAlert('Logo Upload Failed', msg);
    }
  };

  const hideAllElements = () =>
    onChange({
      showWatermarkCard: false,
      showMiniMap: false,
      showCompassDial: false,
      showCornerLogo: false,
      showGrid: false,
      showPresetsBar: false,
      showZoomBar: false,
      showGpsPill: false,
      showLevelLine: false,
      showFlashBtn: false,
      showTorchBtn: false,
      showSaverBtn: false,
      showGalleryBtn: false,
      showFlipBtn: false,
      showTimerBtn: false,
    });

  const showAllElements = () =>
    onChange({
      showWatermarkCard: true,
      showMiniMap: true,
      showCompassDial: true,
      showGrid: true,
      showPresetsBar: true,
      showZoomBar: true,
      showGpsPill: true,
      showLevelLine: true,
      showFlashBtn: true,
      showTorchBtn: true,
      showSaverBtn: true,
      showGalleryBtn: true,
      showFlipBtn: true,
      showTimerBtn: true,
      showDateTime: true,
      showAddress: true,
      showCoordinates: true,
    });

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={onClose}
    >
      <View style={styles.screen}>
        {/* SOLID HEADER */}
        <View
          style={[
            styles.header,
            {
              paddingTop: Platform.OS === 'android' ? 14 : insets.top + 8,
            },
          ]}
        >
          <Text style={styles.title}>GRIDPROOF STUDIO</Text>
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => setAboutOpen(true)}
              style={styles.resetBtn}
              hitSlop={8}
            >
              <Ionicons name="information-circle-outline" size={20} color={COLORS.textSecondary} />
            </Pressable>
            <Pressable
              onPress={() => {
                showAlert(
                  'Reset All Settings?',
                  'Restore default enterprise configuration. Your gallery photos will not be deleted.',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Reset', style: 'destructive', onPress: onReset },
                  ]
                );
              }}
              style={styles.resetBtn}
              hitSlop={8}
            >
              <Text style={styles.resetText}>RESET</Text>
            </Pressable>
            <Pressable onPress={onClose} style={styles.doneBtn} hitSlop={8}>
              <Text style={styles.doneText}>DONE</Text>
            </Pressable>
          </View>
        </View>

        {/* SOLID DEDICATED LIVE PREVIEW STAGE — ZERO PHOTO BLEED */}
        <View style={styles.previewStage}>
          <View style={styles.previewBackdropLines} pointerEvents="none">
            <View style={[styles.previewGridV, { left: '33.3%' }]} />
            <View style={[styles.previewGridV, { left: '66.6%' }]} />
            <View style={[styles.previewGridH, { top: '50%' }]} />
          </View>
          <Text style={styles.previewBadge}>PREVIEW</Text>
          <WatermarkOverlay
            config={config}
            telemetry={telemetry}
            scaleMultiplier={0.78}
          />
        </View>

        {/* SOLID TAB BAR */}
        <View style={styles.tabBar}>
          {TABS.map((tab) => {
            const active = tab === activeTab;
            return (
              <Pressable
                key={tab}
                onPress={() => setActiveTab(tab)}
                style={[styles.tabItem, active && styles.tabItemActive]}
              >
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  style={[styles.tabText, active && styles.tabTextActive]}
                >
                  {tab}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* OPAQUE GROUPED SETTINGS BODY */}
        <ScrollView
          style={styles.body}
          contentContainerStyle={[
            styles.bodyContent,
            { paddingBottom: insets.bottom + 24 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {activeTab === 'LAYERS' && (
            <View>
              <View style={styles.quickActionRow}>
                <Pressable onPress={showAllElements} style={styles.quickActionBtn}>
                  <Ionicons name="eye-outline" size={15} color={COLORS.accent} />
                  <Text style={[styles.quickActionText, { color: COLORS.accent }]}>
                    SHOW ALL
                  </Text>
                </Pressable>
                <Pressable onPress={hideAllElements} style={styles.quickActionBtn}>
                  <Ionicons name="eye-off-outline" size={15} color={COLORS.textSecondary} />
                  <Text style={styles.quickActionText}>REMOVE ALL</Text>
                </Pressable>
              </View>

              <Text style={styles.sectionLabel}>ON-PHOTO OVERLAYS & WHERE THEY SIT</Text>
              <View style={styles.cardPad}>
                <ToggleRow
                  label="Stamp Card (Main Block)"
                  sublabel="Date, address, GPS, weather & notes"
                  value={config.showWatermarkCard}
                  onValueChange={(v) => onChange({ showWatermarkCard: v })}
                />
                {config.showWatermarkCard && (
                  <View style={{ paddingHorizontal: 14, paddingBottom: 8 }}>
                    <SegmentGroup
                      label="STAMP POSITION"
                      options={[
                        ['top-left', 'TL'],
                        ['top-center', 'TC'],
                        ['top-right', 'TR'],
                        ['center', 'C'],
                        ['bottom-left', 'BL'],
                        ['bottom-center', 'BC'],
                        ['bottom-right', 'BR'],
                      ]}
                      value={config.position}
                      onSelect={(v) => onChange({ position: v as WatermarkPosition })}
                    />
                  </View>
                )}

                <ToggleRow
                  label="Mini-Map Block"
                  value={config.showMiniMap}
                  onValueChange={(v) => onChange({ showMiniMap: v })}
                />
                {config.showMiniMap && (
                  <View style={{ paddingHorizontal: 14, paddingBottom: 8 }}>
                    <SegmentGroup
                      label="MAP CORNER"
                      options={[
                        ['top-left', 'TL'],
                        ['top-right', 'TR'],
                        ['bottom-left', 'BL'],
                        ['bottom-right', 'BR'],
                      ]}
                      value={config.mapPosition}
                      onSelect={(v) => onChange({ mapPosition: v as OverlayCorner })}
                    />
                  </View>
                )}

                <ToggleRow
                  label="Compass Dial"
                  value={config.showCompassDial}
                  onValueChange={(v) => onChange({ showCompassDial: v })}
                />
                {config.showCompassDial && (
                  <View style={{ paddingHorizontal: 14, paddingBottom: 8 }}>
                    <SegmentGroup
                      label="COMPASS CORNER"
                      options={[
                        ['top-left', 'TL'],
                        ['top-right', 'TR'],
                        ['bottom-left', 'BL'],
                        ['bottom-right', 'BR'],
                      ]}
                      value={config.compassPosition}
                      onSelect={(v) => onChange({ compassPosition: v as OverlayCorner })}
                    />
                  </View>
                )}

                <ToggleRow
                  label="POWERGRID / Corner Logo"
                  sublabel="Unchecked by default"
                  value={config.showCornerLogo}
                  onValueChange={(v) => onChange({ showCornerLogo: v })}
                />
                {config.showCornerLogo && (
                  <View style={{ paddingHorizontal: 14, paddingBottom: 8 }}>
                    <SegmentGroup
                      label="LOGO CORNER"
                      options={[
                        ['top-left', 'TL'],
                        ['top-right', 'TR'],
                        ['bottom-left', 'BL'],
                        ['bottom-right', 'BR'],
                      ]}
                      value={config.cornerLogoPosition}
                      onSelect={(v) => onChange({ cornerLogoPosition: v as OverlayCorner })}
                    />
                  </View>
                )}

                <ToggleRow
                  label="Stamp Card Logo"
                  sublabel={config.logoUri ? 'Turn off to remove logo' : 'Import PNG/JPG in MARK'}
                  value={Boolean(config.logoUri)}
                  onValueChange={(v) => {
                    if (!v) onChange({ logoUri: null });
                    else void pickLogo();
                  }}
                  last
                />
              </View>

              <Text style={styles.sectionLabel}>CAMERA SCREEN CONTROLS (SHOW / HIDE)</Text>
              <View style={styles.card}>
                <ToggleRow
                  label="Flash Button"
                  value={config.showFlashBtn}
                  onValueChange={(v) => onChange({ showFlashBtn: v })}
                />
                <ToggleRow
                  label="Torch Button"
                  value={config.showTorchBtn}
                  onValueChange={(v) => onChange({ showTorchBtn: v })}
                />
                <ToggleRow
                  label="Battery Saver Button"
                  value={config.showSaverBtn}
                  onValueChange={(v) => onChange({ showSaverBtn: v })}
                />
                <ToggleRow
                  label="GPS Status Pill"
                  value={config.showGpsPill}
                  onValueChange={(v) => onChange({ showGpsPill: v })}
                />
                <ToggleRow
                  label="Rule-of-Thirds Grid"
                  value={config.showGrid}
                  onValueChange={(v) => onChange({ showGrid: v })}
                />
                <ToggleRow
                  label="Horizon Spirit Level"
                  value={config.showLevelLine}
                  onValueChange={(v) => onChange({ showLevelLine: v })}
                />
                <ToggleRow
                  label="Presets Bar (FIELD / PROOF)"
                  value={config.showPresetsBar}
                  onValueChange={(v) => onChange({ showPresetsBar: v })}
                />
                <ToggleRow
                  label="Zoom Controls (1× / 2× / 3× / 5×)"
                  value={config.showZoomBar}
                  onValueChange={(v) => onChange({ showZoomBar: v })}
                />
                <ToggleRow
                  label="Timer Pill (OFF / 3S / 5S / 10S)"
                  value={config.showTimerBtn}
                  onValueChange={(v) => onChange({ showTimerBtn: v })}
                />
                <ToggleRow
                  label="Gallery Button"
                  value={config.showGalleryBtn}
                  onValueChange={(v) => onChange({ showGalleryBtn: v })}
                />
                <ToggleRow
                  label="Flip Camera Button"
                  value={config.showFlipBtn}
                  onValueChange={(v) => onChange({ showFlipBtn: v })}
                  last
                />
              </View>
            </View>
          )}

          {activeTab === 'TIME' && (
            <View>
              <View style={styles.card}>
                <ToggleRow
                  label="Display Date & Time"
                  value={config.showDateTime}
                  onValueChange={(v) => onChange({ showDateTime: v })}
                />
                <ToggleRow
                  label="Millisecond Precision (0.001 s)"
                  value={config.showMilliseconds}
                  onValueChange={(v) => onChange({ showMilliseconds: v })}
                />
                <ToggleRow
                  label="Network-Verified Time"
                  sublabel={
                    config.useNetworkTime
                      ? telemetry.networkSynced
                        ? 'Synced with external server clock'
                        : 'Offline — using device clock'
                      : 'Using local device clock'
                  }
                  value={config.useNetworkTime}
                  onValueChange={(v) => onChange({ useNetworkTime: v })}
                  last
                />
              </View>

              <Text style={styles.sectionLabel}>CUSTOM PREFIX & SUFFIX</Text>
              <View style={styles.inlineSegment}>
                <TextInput
                  style={[styles.textInput, { flex: 1, marginTop: 0, marginBottom: 0 }]}
                  value={config.datePrefix}
                  onChangeText={(text) => onChange({ datePrefix: text })}
                  placeholder="Prefix (DATE:)"
                  placeholderTextColor={COLORS.textMuted}
                  maxLength={14}
                />
                <TextInput
                  style={[styles.textInput, { flex: 1, marginTop: 0, marginBottom: 0 }]}
                  value={config.dateSuffix}
                  onChangeText={(text) => onChange({ dateSuffix: text })}
                  placeholder="Suffix (IST)"
                  placeholderTextColor={COLORS.textMuted}
                  maxLength={10}
                />
              </View>

              <Text style={styles.sectionLabel}>
                FORMAT CATALOG ({TIMESTAMP_FORMATS.length})
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.filterStrip}
              >
                {(['ALL', 'ISO', 'Numeric', 'Editorial', 'Compact'] as const).map((cat) => {
                  const active = formatFilter === cat;
                  return (
                    <Pressable
                      key={cat}
                      onPress={() => setFormatFilter(cat)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {cat.toUpperCase()}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <View style={styles.card}>
                {filteredFormats.map((item, idx) => {
                  const selected = config.formatId === item.id;
                  const preview = formatTimestamp(
                    telemetry.now,
                    item.id,
                    config.showMilliseconds,
                    config.datePrefix,
                    config.dateSuffix
                  );
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => onChange({ formatId: item.id })}
                      style={[
                        styles.formatRow,
                        selected && styles.formatRowActive,
                        idx === filteredFormats.length - 1 && { borderBottomWidth: 0 },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.formatPreview, selected && { color: COLORS.accent }]}>
                          {preview}
                        </Text>
                        <Text style={styles.formatMeta}>
                          {String(item.id + 1).padStart(2, '0')} · {item.label}
                        </Text>
                      </View>
                      {selected && (
                        <Ionicons name="checkmark-circle" size={18} color={COLORS.accent} />
                      )}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}

          {activeTab === 'DATA' && (
            <View>
              <Text style={styles.sectionLabel}>TELEMETRY FIELDS</Text>
              <View style={styles.card}>
                <ToggleRow
                  label="GPS Coordinates"
                  value={config.showCoordinates}
                  onValueChange={(v) => onChange({ showCoordinates: v })}
                />
                <ToggleRow
                  label="Street Address"
                  sublabel="Auto reverse-geocoded on move"
                  value={config.showAddress}
                  onValueChange={(v) => onChange({ showAddress: v })}
                />
                <ToggleRow
                  label="Live Weather"
                  sublabel="Free Open-Meteo temperature & sky condition"
                  value={config.showWeather}
                  onValueChange={(v) => onChange({ showWeather: v })}
                />
                <ToggleRow
                  label="Audit Verify Code (ID-XXXXXX)"
                  sublabel="Unique hash from time + GPS + sequence #"
                  value={config.showVerifyCode}
                  onValueChange={(v) => onChange({ showVerifyCode: v })}
                />
                <ToggleRow
                  label="Compass Heading Text"
                  value={config.showCompass}
                  onValueChange={(v) => onChange({ showCompass: v })}
                />
                <ToggleRow
                  label="Altitude"
                  value={config.showAltitude}
                  onValueChange={(v) => onChange({ showAltitude: v })}
                />
                <ToggleRow
                  label="Movement Speed"
                  value={config.showSpeed}
                  onValueChange={(v) => onChange({ showSpeed: v })}
                />
                <ToggleRow
                  label="GPS Accuracy (±m)"
                  value={config.showAccuracy}
                  onValueChange={(v) => onChange({ showAccuracy: v })}
                  last
                />
              </View>

              <Text style={styles.sectionLabel}>UNITS & PRECISION</Text>
              <View style={styles.cardPad}>
                <SegmentGroup
                  label="COORDINATES"
                  options={[
                    ['decimal', 'DECIMAL'],
                    ['dms', 'DMS'],
                  ]}
                  value={config.coordFormat}
                  onSelect={(v) => onChange({ coordFormat: v })}
                />
                {config.coordFormat === 'decimal' && (
                  <SegmentGroup
                    label="DECIMALS"
                    options={[
                      ['4', '4 DEC'],
                      ['5', '5 DEC'],
                      ['6', '6 DEC'],
                    ]}
                    value={String(config.coordDecimals)}
                    onSelect={(v) => onChange({ coordDecimals: Number(v) as 4 | 5 | 6 })}
                  />
                )}
                <SegmentGroup
                  label="ALTITUDE / SPEED / WEATHER"
                  options={[
                    ['m', 'M'],
                    ['ft', 'FT'],
                  ]}
                  value={config.altitudeUnit}
                  onSelect={(v) => onChange({ altitudeUnit: v as AltitudeUnit })}
                />
                <View style={styles.inlineSegment}>
                  {([
                    ['kmh', 'KM/H'],
                    ['mph', 'MPH'],
                    ['ms', 'M/S'],
                  ] as [SpeedUnit, string][]).map(([u, label]) => (
                    <Pressable
                      key={u}
                      onPress={() => onChange({ speedUnit: u })}
                      style={[styles.segmentBtn, config.speedUnit === u && styles.segmentBtnActive]}
                    >
                      <Text
                        style={[
                          styles.segmentText,
                          config.speedUnit === u && styles.segmentTextActive,
                        ]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  ))}
                  {([
                    ['c', '°C'],
                    ['f', '°F'],
                  ] as [TempUnit, string][]).map(([u, label]) => (
                    <Pressable
                      key={u}
                      onPress={() => onChange({ weatherUnit: u })}
                      style={[styles.segmentBtn, config.weatherUnit === u && styles.segmentBtnActive]}
                    >
                      <Text
                        style={[
                          styles.segmentText,
                          config.weatherUnit === u && styles.segmentTextActive,
                        ]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <ToggleRow
                  label="Show LAT / LON Labels"
                  value={config.showCoordLabels}
                  onValueChange={(v) => onChange({ showCoordLabels: v })}
                  last
                />
              </View>

              <Text style={styles.sectionLabel}>MINI-MAP & COMPASS POSITION</Text>
              <View style={styles.cardPad}>
                <ToggleRow
                  label="Mini-Map Overlay"
                  value={config.showMiniMap}
                  onValueChange={(v) => onChange({ showMiniMap: v })}
                />
                {config.showMiniMap && (
                  <>
                    <SegmentGroup
                      label="MAP STYLE"
                      options={[
                        ['standard', 'STREET'],
                        ['topo', 'TOPO'],
                        ['mono', 'DARK'],
                      ]}
                      value={config.mapStyle}
                      onSelect={(v) => onChange({ mapStyle: v as MapStyleId })}
                    />
                    <SegmentGroup
                      label="MAP ZOOM"
                      options={[
                        ['13', 'Z13'],
                        ['15', 'Z15'],
                        ['16', 'Z16'],
                        ['17', 'Z17'],
                        ['18', 'Z18'],
                      ]}
                      value={String(config.mapZoom)}
                      onSelect={(v) => onChange({ mapZoom: Number(v) })}
                    />
                    <SegmentGroup
                      label="MAP CORNER"
                      options={[
                        ['top-left', 'TL'],
                        ['top-right', 'TR'],
                        ['bottom-left', 'BL'],
                        ['bottom-right', 'BR'],
                      ]}
                      value={config.mapPosition}
                      onSelect={(v) => onChange({ mapPosition: v as OverlayCorner })}
                    />
                    <SegmentGroup
                      label="MAP SIZE"
                      options={[
                        ['sm', 'S'],
                        ['md', 'M'],
                        ['lg', 'L'],
                      ]}
                      value={config.mapSize}
                      onSelect={(v) => onChange({ mapSize: v as LogoSize })}
                    />
                  </>
                )}

                <ToggleRow
                  label="Compass Dial"
                  value={config.showCompassDial}
                  onValueChange={(v) => onChange({ showCompassDial: v })}
                  last={!config.showCompassDial}
                />
                {config.showCompassDial && (
                  <SegmentGroup
                    label="COMPASS CORNER"
                    options={[
                      ['top-left', 'TL'],
                      ['top-right', 'TR'],
                      ['bottom-left', 'BL'],
                      ['bottom-right', 'BR'],
                    ]}
                    value={config.compassPosition}
                    onSelect={(v) => onChange({ compassPosition: v as OverlayCorner })}
                  />
                )}
              </View>
            </View>
          )}

          {activeTab === 'STYLE' && (
            <View>
              <Text style={styles.sectionLabel}>LAYOUT TEMPLATE</Text>
              <View style={styles.templateGrid}>
                {TEMPLATES.map((tpl) => {
                  const active = config.template === tpl.id;
                  return (
                    <Pressable
                      key={tpl.id}
                      onPress={() => onChange({ template: tpl.id })}
                      style={[styles.templateCard, active && styles.templateCardActive]}
                    >
                      <Text style={[styles.templateTitle, active && { color: COLORS.accent }]}>
                        {tpl.label}
                      </Text>
                      <Text style={styles.templateDesc}>{tpl.desc}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.sectionLabel}>ANCHOR POSITION (7 POINTS)</Text>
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

              <Text style={styles.sectionLabel}>TYPOGRAPHY</Text>
              <View style={styles.cardPad}>
                <SegmentGroup
                  label="FONT FAMILY"
                  options={[
                    ['mono', 'MONO'],
                    ['sans', 'SANS'],
                    ['serif', 'SERIF'],
                    ['condensed', 'COND'],
                  ]}
                  value={config.fontFamily}
                  onSelect={(v) => onChange({ fontFamily: v as FontFamilyId })}
                />
                <SegmentGroup
                  label="SIZE"
                  options={[
                    ['sm', 'S'],
                    ['md', 'M'],
                    ['lg', 'L'],
                    ['xl', 'XL'],
                  ]}
                  value={config.fontScale}
                  onSelect={(v) => onChange({ fontScale: v as FontScale })}
                />
                <SegmentGroup
                  label="WEIGHT & TRACKING"
                  options={[
                    ['normal', 'REGULAR'],
                    ['bold', 'BOLD'],
                  ]}
                  value={config.fontWeight}
                  onSelect={(v) => onChange({ fontWeight: v as FontWeightId })}
                />
                <SegmentGroup
                  label="SPACING"
                  options={[
                    ['tight', 'TIGHT'],
                    ['normal', 'NORMAL'],
                    ['wide', 'WIDE'],
                  ]}
                  value={config.letterSpacing}
                  onSelect={(v) => onChange({ letterSpacing: v as LetterSpacingId })}
                />
                <SegmentGroup
                  label="ALIGN"
                  options={[
                    ['auto', 'AUTO'],
                    ['left', 'LEFT'],
                    ['center', 'CTR'],
                    ['right', 'RIGHT'],
                  ]}
                  value={config.textAlign}
                  onSelect={(v) => onChange({ textAlign: v as TextAlignOverride })}
                />
                <SegmentGroup
                  label="MARGIN"
                  options={[
                    ['compact', 'TIGHT'],
                    ['normal', 'NORMAL'],
                    ['spacious', 'WIDE'],
                  ]}
                  value={config.marginPreset}
                  onSelect={(v) => onChange({ marginPreset: v as MarginPreset })}
                />

                <Text style={styles.microSubLabel}>ACCENT / TAG COLOR</Text>
                <View style={styles.swatchRow}>
                  {ACCENT_SWATCHES.map((sw) => {
                    const active = config.accentColor === sw.color;
                    return (
                      <Pressable
                        key={sw.id}
                        onPress={() => onChange({ accentColor: sw.color })}
                        style={[styles.swatchWrap, active && { borderColor: sw.color }]}
                      >
                        <View style={[styles.swatchDot, { backgroundColor: sw.color }]} />
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={styles.microSubLabel}>INK COLOR</Text>
                <View style={styles.swatchRow}>
                  {INK_SWATCHES.map((sw) => {
                    const active = config.textColor === sw.color;
                    return (
                      <Pressable
                        key={sw.id}
                        onPress={() => onChange({ textColor: sw.color })}
                        style={[styles.swatchWrap, active && styles.swatchWrapActive]}
                      >
                        <View style={[styles.swatchDot, { backgroundColor: sw.color }]} />
                      </Pressable>
                    );
                  })}
                </View>

                <ToggleRow
                  label="Text Shadow"
                  value={config.textShadow}
                  onValueChange={(v) => onChange({ textShadow: v })}
                />
                <ToggleRow
                  label="Accent Index Bar"
                  value={config.showAccentBar}
                  onValueChange={(v) => onChange({ showAccentBar: v })}
                  last
                />
              </View>

              <Text style={styles.sectionLabel}>BACKPLATE</Text>
              <View style={styles.cardPad}>
                <SegmentGroup
                  label="STYLE"
                  options={[
                    ['none', 'NONE'],
                    ['glass', 'GLASS'],
                    ['plate', 'SOLID'],
                  ]}
                  value={config.plateStyle}
                  onSelect={(v) => onChange({ plateStyle: v as PlateStyle })}
                />
                {config.plateStyle !== 'none' && (
                  <>
                    <SegmentGroup
                      label="BACKGROUND COLOR"
                      options={(Object.keys(BG_COLORS) as BgColorId[]).map((id) => [
                        id,
                        BG_COLORS[id].label,
                      ])}
                      value={config.bgColor}
                      onSelect={(v) => onChange({ bgColor: v as BgColorId })}
                    />
                    <SegmentGroup
                      label="BACKGROUND OPACITY"
                      options={[
                        ['0', '0%'],
                        ['0.35', '35%'],
                        ['0.56', '56%'],
                        ['0.75', '75%'],
                        ['0.9', '90%'],
                      ]}
                      value={String(config.bgOpacity)}
                      onSelect={(v) => onChange({ bgOpacity: Number(v) })}
                    />
                    <SegmentGroup
                      label="BOX BORDER"
                      options={[
                        ['none', 'NONE'],
                        ['subtle', 'SUBTLE'],
                        ['accent', 'ACCENT'],
                        ['solid', 'WHITE'],
                      ]}
                      value={config.borderStyle}
                      onSelect={(v) => onChange({ borderStyle: v as BorderStyleId })}
                    />
                    <SegmentGroup
                      label="CORNERS"
                      options={[
                        ['sharp', 'SHARP'],
                        ['soft', 'SOFT'],
                        ['round', 'ROUND'],
                      ]}
                      value={config.cornerPreset}
                      onSelect={(v) => onChange({ cornerPreset: v as CornerPreset })}
                    />
                  </>
                )}
              </View>
            </View>
          )}

          {activeTab === 'MARK' && (
            <View>
              <Text style={styles.sectionLabel}>POWERGRID FIELD WORKFLOWS</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.filterStrip}
              >
                {PG_WORKFLOWS.map((wf) => (
                  <Pressable
                    key={wf.id}
                    onPress={() => onChange(wf.patch)}
                    style={[styles.chip, styles.chipActive]}
                  >
                    <Text style={[styles.chipText, styles.chipTextActive]}>
                      {wf.label}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              {onStartScan && (
                <Pressable onPress={onStartScan} style={styles.scanAssetBtn}>
                  <Ionicons name="qr-code-outline" size={18} color={COLORS.black} />
                  <Text style={styles.scanAssetBtnText}>
                    SCAN ASSET QR / BARCODE STICKER
                  </Text>
                </Pressable>
              )}

              <Text style={styles.sectionLabel}>SAVED CUSTOM PROFILES</Text>
              <View style={styles.cardPad}>
                <View style={styles.profileAddRow}>
                  <TextInput
                    style={[styles.textInput, { flex: 1, marginTop: 0, marginBottom: 0 }]}
                    value={profileName}
                    onChangeText={setProfileName}
                    placeholder="Profile name (e.g. Mataur 765kV)"
                    placeholderTextColor={COLORS.textMuted}
                    maxLength={28}
                  />
                  <Pressable onPress={handleSaveProfile} style={styles.profileSaveBtn}>
                    <Text style={styles.profileSaveBtnText}>SAVE</Text>
                  </Pressable>
                </View>
                {profiles.length > 0 && (
                  <View style={{ marginTop: 10, gap: 6 }}>
                    {profiles.map((p) => (
                      <View key={p.id} style={styles.profileItemRow}>
                        <Pressable
                          onPress={() => onChange(p.config)}
                          style={{ flex: 1 }}
                        >
                          <Text numberOfLines={1} style={styles.profileItemName}>
                            {p.name}
                          </Text>
                          <Text style={styles.profileItemMeta}>Tap to apply profile</Text>
                        </Pressable>
                        <Pressable
                          onPress={() => handleDeleteProfile(p.id)}
                          hitSlop={8}
                          style={{ padding: 4 }}
                        >
                          <Ionicons name="trash-outline" size={16} color={COLORS.error} />
                        </Pressable>
                      </View>
                    ))}
                  </View>
                )}
              </View>

              <Text style={styles.sectionLabel}>INSPECTION STATUS & INTEGRITY</Text>
              <View style={styles.cardPad}>
                <SegmentGroup
                  label="DEFECT PRIORITY (POWERGRID MATRIX)"
                  options={[
                    ['none', 'NONE'],
                    ['ok', 'OK'],
                    ['minor', 'CAT-III'],
                    ['major', 'CAT-II'],
                    ['critical', 'CAT-I'],
                  ]}
                  value={config.defectStatus}
                  onSelect={(v) => onChange({ defectStatus: v as DefectStatusId })}
                />
                <SegmentGroup
                  label="PHOTO DOCUMENTATION PHASE"
                  options={[
                    ['none', 'NONE'],
                    ['before', 'BEFORE'],
                    ['after', 'AFTER'],
                    ['defect', 'DEFECT'],
                    ['reading', 'METER'],
                  ]}
                  value={config.photoPhase}
                  onSelect={(v) => onChange({ photoPhase: v as PhotoPhaseId })}
                />
                <ToggleRow
                  label="Tamper Alerts (Mock GPS / Drift)"
                  sublabel="Flags spoofed GPS or >2 min phone clock drift"
                  value={config.showTamperBadge}
                  onValueChange={(v) => onChange({ showTamperBadge: v })}
                  last
                />
              </View>

              <Text style={styles.sectionLabel}>PROJECT & IDENTITY</Text>
              <View style={styles.card}>
                <ToggleRow
                  label="Project / Substation Name"
                  sublabel="e.g. 765/400kV Substation Mataur"
                  value={config.showProjectName}
                  onValueChange={(v) => onChange({ showProjectName: v })}
                />
                <ToggleRow
                  label="Asset / Equipment / Tower ID"
                  sublabel="e.g. 400kV BAY 401 · ICT-2 · TWR 142"
                  value={config.showAssetTag}
                  onValueChange={(v) => onChange({ showAssetTag: v })}
                />
                <ToggleRow
                  label="PTW / Work Order No."
                  sublabel="e.g. PTW-2026-401"
                  value={config.showPtwNumber}
                  onValueChange={(v) => onChange({ showPtwNumber: v })}
                />
                <ToggleRow
                  label="Substation Meter / Gauge Reading"
                  sublabel="SF6, OTI/WTI, IR ΔT, LA mA, Load, Earth Ω"
                  value={config.showReadings}
                  onValueChange={(v) => onChange({ showReadings: v })}
                />
                <ToggleRow
                  label="Inspector / Employee ID"
                  sublabel="e.g. 60011301 · A. Kumar"
                  value={config.showInspector}
                  onValueChange={(v) => onChange({ showInspector: v })}
                />
                <ToggleRow
                  label="Header Tag"
                  value={config.showNoteLabel}
                  onValueChange={(v) => onChange({ showNoteLabel: v })}
                />
                <ToggleRow
                  label="Sequence Counter"
                  sublabel={`Next ID: #${String(config.sequenceNumber).padStart(4, '0')}`}
                  value={config.showSequenceNumber}
                  onValueChange={(v) => onChange({ showSequenceNumber: v })}
                />
                <ToggleRow
                  label="Custom Note & Emoji"
                  value={config.showCustomText}
                  onValueChange={(v) => onChange({ showCustomText: v })}
                />
                <ToggleRow
                  label="Bottom Footer Line"
                  sublabel="e.g. CONFIDENTIAL · INTERNAL AUDIT"
                  value={config.showExtraFooter}
                  onValueChange={(v) => onChange({ showExtraFooter: v })}
                  last
                />
              </View>

              <Text style={styles.sectionLabel}>EDIT ALL BOX TEXT (LIVE)</Text>
              <View style={styles.cardPad}>
                <Text style={styles.microSubLabel}>CUSTOM ADDRESS (LEAVE EMPTY FOR AUTO GPS)</Text>
                <TextInput
                  style={[styles.textInput, { marginTop: 2 }]}
                  value={config.customAddress}
                  onChangeText={(text) => onChange({ customAddress: text })}
                  placeholder="Override street address..."
                  placeholderTextColor={COLORS.textMuted}
                  maxLength={96}
                />

                <Text style={styles.microSubLabel}>CUSTOM COORDINATES (LEAVE EMPTY FOR AUTO)</Text>
                <TextInput
                  style={[styles.textInput, { marginTop: 2 }]}
                  value={config.customCoordinates}
                  onChangeText={(text) => onChange({ customCoordinates: text })}
                  placeholder="Override lat/lon text..."
                  placeholderTextColor={COLORS.textMuted}
                  maxLength={64}
                />

                <Text style={styles.microSubLabel}>SEQUENCE NUMBER PREFIX</Text>
                <TextInput
                  style={[styles.textInput, { marginTop: 2 }]}
                  value={config.sequencePrefix}
                  onChangeText={(text) => onChange({ sequencePrefix: text })}
                  placeholder="# or LOG- or NO."
                  placeholderTextColor={COLORS.textMuted}
                  maxLength={10}
                />

                <Text style={styles.microSubLabel}>ASSET & EMPLOYEE LABEL PREFIXES</Text>
                <View style={styles.inlineSegment}>
                  <TextInput
                    style={[styles.textInput, { flex: 1, marginTop: 2 }]}
                    value={config.assetPrefix}
                    onChangeText={(text) => onChange({ assetPrefix: text })}
                    placeholder="ASSET (or BAY/TOWER)"
                    placeholderTextColor={COLORS.textMuted}
                    maxLength={12}
                  />
                  <TextInput
                    style={[styles.textInput, { flex: 1, marginTop: 2 }]}
                    value={config.inspectorPrefix}
                    onChangeText={(text) => onChange({ inspectorPrefix: text })}
                    placeholder="EMP (or ID/ENG)"
                    placeholderTextColor={COLORS.textMuted}
                    maxLength={12}
                  />
                </View>

                <Text style={styles.microSubLabel}>EXTRA FOOTER LINE</Text>
                <TextInput
                  style={[styles.textInput, { marginTop: 2, marginBottom: 4 }]}
                  value={config.extraFooterText}
                  onChangeText={(text) =>
                    onChange({
                      extraFooterText: text,
                      showExtraFooter: text.trim().length > 0 ? true : config.showExtraFooter,
                    })
                  }
                  placeholder="e.g. CONFIDENTIAL · POWERGRID AUDIT"
                  placeholderTextColor={COLORS.textMuted}
                  maxLength={80}
                />

                {(config.customAddress.length > 0 ||
                  config.customCoordinates.length > 0 ||
                  config.extraFooterText.length > 0 ||
                  config.sequencePrefix !== '#') && (
                  <Pressable
                    onPress={() =>
                      onChange({
                        customAddress: '',
                        customCoordinates: '',
                        sequencePrefix: '#',
                        extraFooterText: '',
                        showExtraFooter: false,
                      })
                    }
                    style={[styles.resetSeqBtn, { marginTop: 8 }]}
                  >
                    <Text style={styles.resetSeqText}>RESTORE AUTO TEXT</Text>
                  </Pressable>
                )}
              </View>

              <Text style={styles.sectionLabel}>LINE ORDER (TOP TO BOTTOM)</Text>
              <View style={styles.card}>
                {(() => {
                  const renderLiveOrderPreview = (rowId: StampRowId): string => {
                  switch (rowId) {
                    case 'header': {
                      const parts: string[] = [];
                      if (config.showNoteLabel && config.noteLabel.trim()) {
                        parts.push(config.noteLabel.trim().toUpperCase());
                      }
                      if (config.showSequenceNumber) {
                        parts.push(
                          `${config.sequencePrefix ?? '#'}${String(telemetry.sequenceNumber).padStart(4, '0')}`
                        );
                      }
                      if (config.defectStatus !== 'none') {
                        parts.push(config.defectStatus.toUpperCase());
                      }
                      if (telemetry.networkSynced) parts.push('NET');
                      return parts.length > 0 ? parts.join(' · ') : '(Header hidden)';
                    }
                    case 'project':
                      return config.showProjectName && config.projectName.trim()
                        ? config.projectName.trim()
                        : '(Project / Site name empty)';
                    case 'asset': {
                      const parts: string[] = [];
                      if (config.showAssetTag && config.assetTag.trim()) {
                        parts.push(`${config.assetPrefix || 'ASSET'} ${config.assetTag.trim()}`);
                      }
                      if (config.showInspector && config.inspectorName.trim()) {
                        parts.push(
                          `${config.inspectorPrefix || 'EMP'} ${config.inspectorName.trim()}`
                        );
                      }
                      return parts.length > 0 ? parts.join(' · ') : '(Asset / Emp ID empty)';
                    }
                    case 'readings':
                      return config.showReadings && config.readingValue.trim()
                        ? `${(config.readingLabel || 'READ').toUpperCase()}: ${config.readingValue.trim()}`
                        : '(Meter / gauge reading empty)';
                    case 'datetime':
                      return config.showDateTime
                        ? formatTimestamp(
                            telemetry.now,
                            config.formatId,
                            config.showMilliseconds,
                            config.datePrefix,
                            config.dateSuffix
                          )
                        : '(Date & Time hidden)';
                    case 'divider':
                      return '────────────────────';
                    case 'address': {
                      const addr = config.customAddress.trim() || telemetry.address;
                      return config.showAddress
                        ? addr || '(Waiting for GPS address)'
                        : '(Address hidden)';
                    }
                    case 'coords': {
                      const coord =
                        config.customCoordinates.trim() ||
                        formatCoordinates(
                          telemetry.latitude,
                          telemetry.longitude,
                          config.coordFormat,
                          config.coordDecimals,
                          config.showCoordLabels
                        );
                      return config.showCoordinates
                        ? coord || '(Waiting for GPS coordinates)'
                        : '(Coordinates hidden)';
                    }
                    case 'meta': {
                      const chips: string[] = [];
                      if (config.showCompass) {
                        const h = formatHeading(telemetry.headingDeg);
                        if (h) chips.push(h);
                      }
                      if (config.showAltitude) {
                        const a = formatAltitude(telemetry.altitude, config.altitudeUnit);
                        if (a) chips.push(`ALT ${a}`);
                      }
                      if (config.showSpeed) {
                        const sp = formatSpeed(telemetry.speedMs, config.speedUnit);
                        if (sp) chips.push(sp);
                      }
                      if (config.showAccuracy && telemetry.accuracy !== null) {
                        chips.push(`±${Math.round(telemetry.accuracy)}m`);
                      }
                      if (config.showWeather) {
                        const w = formatWeather(
                          telemetry.weatherTempC,
                          telemetry.weatherLabel,
                          config.weatherUnit
                        );
                        if (w) chips.push(w);
                      }
                      if (config.showVerifyCode) {
                        chips.push(
                          computeVerifyCode(
                            telemetry.now,
                            telemetry.latitude,
                            telemetry.longitude,
                            telemetry.sequenceNumber
                          )
                        );
                      }
                      return chips.length > 0 ? chips.join(' · ') : '(Telemetry empty)';
                    }
                    case 'note':
                      return config.showCustomText && config.customText.trim()
                        ? config.customText.trim()
                        : '(Custom note empty)';
                    case 'footer':
                      return config.showExtraFooter && config.extraFooterText.trim()
                        ? config.extraFooterText.trim()
                        : '(Footer line empty)';
                    default:
                      return ROW_LABELS[rowId];
                  }
                };

                return (Array.isArray(config.rowOrder) && config.rowOrder.length > 0
                  ? config.rowOrder
                  : [...DEFAULT_ROW_ORDER]
                ).map((rowId, idx, arr) => {
                  const moveRow = (dir: -1 | 1) => {
                    const target = idx + dir;
                    if (target < 0 || target >= arr.length) return;
                    const next = [...arr];
                    const [moved] = next.splice(idx, 1);
                    next.splice(target, 0, moved);
                    onChange({ rowOrder: next });
                  };
                  return (
                    <View
                      key={rowId}
                      style={[
                        styles.orderRow,
                        idx === arr.length - 1 && { borderBottomWidth: 0 },
                      ]}
                    >
                      <Text style={styles.orderIndex}>{idx + 1}</Text>
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text numberOfLines={1} style={styles.orderLiveText}>
                          {renderLiveOrderPreview(rowId)}
                        </Text>
                        <Text numberOfLines={1} style={styles.orderSubText}>
                          {ROW_LABELS[rowId]}
                        </Text>
                      </View>
                      <View style={styles.orderBtns}>
                        <Pressable
                          onPress={() => moveRow(-1)}
                          disabled={idx === 0}
                          style={[styles.orderBtn, idx === 0 && { opacity: 0.3 }]}
                          hitSlop={6}
                        >
                          <Ionicons name="arrow-up" size={14} color={COLORS.textPrimary} />
                        </Pressable>
                        <Pressable
                          onPress={() => moveRow(1)}
                          disabled={idx === arr.length - 1}
                          style={[
                            styles.orderBtn,
                            idx === arr.length - 1 && { opacity: 0.3 },
                          ]}
                          hitSlop={6}
                        >
                          <Ionicons name="arrow-down" size={14} color={COLORS.textPrimary} />
                        </Pressable>
                      </View>
                    </View>
                  );
                });
                })()}
              </View>
              <Pressable
                onPress={() => onChange({ rowOrder: [...DEFAULT_ROW_ORDER] })}
                style={styles.resetSeqBtn}
              >
                <Text style={styles.resetSeqText}>RESET DEFAULT ORDER</Text>
              </Pressable>

              {config.showProjectName && (
                <TextInput
                  style={styles.textInput}
                  value={config.projectName}
                  onChangeText={(text) => onChange({ projectName: text })}
                  placeholder="Project / site name..."
                  placeholderTextColor={COLORS.textMuted}
                  maxLength={48}
                />
              )}

              {config.showAssetTag && (
                <>
                  <TextInput
                    style={styles.textInput}
                    value={config.assetTag}
                    onChangeText={(text) => onChange({ assetTag: text })}
                    placeholder="Asset / Bay / Tower ID (e.g. 400kV BAY-401)"
                    placeholderTextColor={COLORS.textMuted}
                    maxLength={32}
                    autoCapitalize="characters"
                  />
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.filterStrip}
                  >
                    {QUICK_VOLTAGE_TAGS.map((vTag) => (
                      <Pressable
                        key={vTag}
                        onPress={() =>
                          onChange({
                            assetTag: config.assetTag.trim()
                              ? `${vTag} ${config.assetTag.replace(/^(765kV|400kV|220kV|132kV|OPGW|REACTOR)\s*/i, '')}`.trim()
                              : vTag,
                          })
                        }
                        style={styles.chip}
                      >
                        <Text style={styles.chipText}>{vTag}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.filterStrip}
                  >
                    {QUICK_EQUIPMENT_TAGS.map((eq) => (
                      <Pressable
                        key={eq}
                        onPress={() =>
                          onChange({
                            assetTag: config.assetTag.includes(eq)
                              ? config.assetTag
                              : `${config.assetTag.trim()} ${eq}`.trim(),
                          })
                        }
                        style={styles.chip}
                      >
                        <Text style={styles.chipText}>{eq}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </>
              )}

              {config.showPtwNumber && (
                <TextInput
                  style={styles.textInput}
                  value={config.ptwNumber}
                  onChangeText={(text) => onChange({ ptwNumber: text })}
                  placeholder="PTW / Work Order No. (e.g. PTW-2026-401)"
                  placeholderTextColor={COLORS.textMuted}
                  maxLength={28}
                  autoCapitalize="characters"
                />
              )}

              {config.showReadings && (
                <View style={styles.cardPad}>
                  <Text style={styles.microSubLabel}>
                    SUBSTATION / LINE READING TYPE
                  </Text>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.filterStrip}
                  >
                    {READING_PRESETS.map((rp) => {
                      const active = config.readingLabel === rp.label;
                      return (
                        <Pressable
                          key={rp.label}
                          onPress={() => onChange({ readingLabel: rp.label })}
                          style={[styles.chip, active && styles.chipActive]}
                        >
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>
                            {rp.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                  <View style={styles.inlineSegment}>
                    <TextInput
                      style={[styles.textInput, { flex: 0.42, marginTop: 0, marginBottom: 0 }]}
                      value={config.readingLabel}
                      onChangeText={(text) => onChange({ readingLabel: text })}
                      placeholder="Label"
                      placeholderTextColor={COLORS.textMuted}
                      maxLength={14}
                      autoCapitalize="characters"
                    />
                    <TextInput
                      style={[styles.textInput, { flex: 0.58, marginTop: 0, marginBottom: 0 }]}
                      value={config.readingValue}
                      onChangeText={(text) => onChange({ readingValue: text })}
                      placeholder={
                        READING_PRESETS.find((r) => r.label === config.readingLabel)
                          ?.placeholder ?? 'Enter reading...'
                      }
                      placeholderTextColor={COLORS.textMuted}
                      maxLength={32}
                    />
                  </View>
                </View>
              )}

              <Text style={styles.sectionLabel}>QUICK SAFETY & BAY CHIPS (ADD TO NOTE)</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.filterStrip}
              >
                {SAFETY_CHIPS.map((chip) => (
                  <Pressable
                    key={chip}
                    onPress={() =>
                      onChange({
                        showCustomText: true,
                        customText: config.customText.includes(chip)
                          ? config.customText
                          : config.customText.trim()
                            ? `${config.customText.trim()} · ${chip}`
                            : chip,
                      })
                    }
                    style={styles.chip}
                  >
                    <Text style={styles.chipText}>{chip}</Text>
                  </Pressable>
                ))}
              </ScrollView>

              {config.showInspector && (
                <TextInput
                  style={styles.textInput}
                  value={config.inspectorName}
                  onChangeText={(text) => onChange({ inspectorName: text })}
                  placeholder="Employee ID / Inspector Name"
                  placeholderTextColor={COLORS.textMuted}
                  maxLength={36}
                />
              )}

              {config.showNoteLabel && (
                <>
                  <TextInput
                    style={styles.textInput}
                    value={config.noteLabel}
                    onChangeText={(text) => onChange({ noteLabel: text })}
                    placeholder="INSPECTION"
                    placeholderTextColor={COLORS.textMuted}
                    maxLength={24}
                    autoCapitalize="characters"
                  />
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.filterStrip}
                  >
                    {QUICK_LABELS.map((lbl) => (
                      <Pressable
                        key={lbl}
                        onPress={() => onChange({ noteLabel: lbl })}
                        style={[styles.chip, config.noteLabel === lbl && styles.chipActive]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            config.noteLabel === lbl && styles.chipTextActive,
                          ]}
                        >
                          {lbl}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </>
              )}

              {config.showSequenceNumber && (
                <Pressable
                  onPress={() => onChange({ sequenceNumber: 1 })}
                  style={styles.resetSeqBtn}
                >
                  <Text style={styles.resetSeqText}>RESET COUNTER TO #0001</Text>
                </Pressable>
              )}

              {config.showCustomText && (
                <TextInput
                  style={[styles.textInput, { minHeight: 68, textAlignVertical: 'top' }]}
                  value={config.customText}
                  onChangeText={(text) => onChange({ customText: text })}
                  placeholder="Enter custom notes, reference IDs, or emojis..."
                  placeholderTextColor={COLORS.textMuted}
                  maxLength={140}
                  multiline
                />
              )}

              <Text style={styles.sectionLabel}>TOP-RIGHT LOGO (POWERGRID / CUSTOM)</Text>
              <View style={styles.cardPad}>
                <ToggleRow
                  label="Show Corner Logo"
                  sublabel="Unchecked by default · stays crisp on top right"
                  value={config.showCornerLogo}
                  onValueChange={(v) => onChange({ showCornerLogo: v })}
                />
                {config.showCornerLogo && (
                  <>
                    <SegmentGroup
                      label="LOGO STYLE"
                      options={[
                        ['emblem', 'EMBLEM'],
                        ['banner', 'WORDMARK'],
                        ['custom', 'CUSTOM'],
                      ]}
                      value={config.cornerLogoSource}
                      onSelect={(v) => {
                        const src = v as CornerLogoSource;
                        onChange({ cornerLogoSource: src });
                        if (src === 'custom' && !config.logoUri) {
                          void pickLogo();
                        }
                      }}
                    />
                    {config.cornerLogoSource === 'custom' && (
                      <Pressable
                        onPress={pickLogo}
                        style={[styles.logoPickerBtn, styles.uploadInlineBtn]}
                      >
                        <Ionicons name="cloud-upload-outline" size={16} color={COLORS.accent} />
                        <Text style={[styles.logoPickerText, { color: COLORS.accent }]}>
                          {config.logoUri ? 'CHANGE CUSTOM LOGO' : 'UPLOAD CUSTOM LOGO'}
                        </Text>
                      </Pressable>
                    )}
                    <SegmentGroup
                      label="CORNER"
                      options={[
                        ['top-left', 'TL'],
                        ['top-right', 'TR'],
                        ['bottom-left', 'BL'],
                        ['bottom-right', 'BR'],
                      ]}
                      value={config.cornerLogoPosition}
                      onSelect={(v) => onChange({ cornerLogoPosition: v as OverlayCorner })}
                    />
                    <SegmentGroup
                      label="SIZE"
                      options={[
                        ['sm', 'S'],
                        ['md', 'M'],
                        ['lg', 'L'],
                      ]}
                      value={config.cornerLogoSize}
                      onSelect={(v) => onChange({ cornerLogoSize: v as LogoSize })}
                    />
                    <SegmentGroup
                      label="OPACITY"
                      options={[
                        ['0.65', '65%'],
                        ['0.85', '85%'],
                        ['0.95', '95%'],
                        ['1', '100%'],
                      ]}
                      value={String(config.cornerLogoOpacity)}
                      onSelect={(v) => onChange({ cornerLogoOpacity: Number(v) })}
                    />
                  </>
                )}
              </View>

              <Text style={styles.sectionLabel}>CUSTOM LOGO UPLOAD</Text>
              <View style={styles.cardPad}>
                {config.logoUri ? (
                  <View>
                    <View style={styles.logoPreviewRow}>
                      <Image
                        source={{ uri: config.logoUri }}
                        style={[styles.logoThumb, { opacity: config.logoOpacity }]}
                        resizeMode="contain"
                      />
                      <View style={{ flex: 1, marginLeft: 12 }}>
                        <Text style={styles.rowLabel}>Logo Attached</Text>
                        <View style={styles.logoSizeRow}>
                          {(['sm', 'md', 'lg'] as LogoSize[]).map((sz) => (
                            <Pressable
                              key={sz}
                              onPress={() => onChange({ logoSize: sz })}
                              style={[styles.miniChip, config.logoSize === sz && styles.chipActive]}
                            >
                              <Text
                                style={[
                                  styles.chipText,
                                  config.logoSize === sz && styles.chipTextActive,
                                ]}
                              >
                                {sz.toUpperCase()}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                      </View>
                      <Pressable onPress={() => onChange({ logoUri: null })} hitSlop={8}>
                        <Ionicons name="trash-outline" size={20} color={COLORS.error} />
                      </Pressable>
                    </View>
                    <SegmentGroup
                      label="LOGO OPACITY"
                      options={[
                        ['0.6', '60%'],
                        ['0.8', '80%'],
                        ['1', '100%'],
                      ]}
                      value={String(config.logoOpacity)}
                      onSelect={(v) => onChange({ logoOpacity: Number(v) })}
                    />
                  </View>
                ) : (
                  <Pressable onPress={pickLogo} style={styles.logoPickerBtn}>
                    <Ionicons name="add-circle-outline" size={20} color={COLORS.accent} />
                    <Text style={styles.logoPickerText}>IMPORT PNG / JPG LOGO</Text>
                  </Pressable>
                )}
              </View>
            </View>
          )}

          {activeTab === 'OPTICS' && (
            <View>
              <Text style={styles.sectionLabel}>PHOTO LOOK / TONE</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.filterStrip}
              >
                {PHOTO_LOOKS.map((look) => {
                  const active = config.photoLook === look.id;
                  return (
                    <Pressable
                      key={look.id}
                      onPress={() => onChange({ photoLook: look.id as PhotoLookId })}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {look.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <View style={styles.cardPad}>
                <SegmentGroup
                  label="SIGNATURE GALLERY FRAME"
                  options={[
                    ['none', 'NONE'],
                    ['black', 'BLACK'],
                    ['white', 'WHITE'],
                  ]}
                  value={config.signatureFrame}
                  onSelect={(v) => onChange({ signatureFrame: v as SignatureFrameId })}
                />
                <SegmentGroup
                  label="EXPORT PHOTO SHARPNESS"
                  options={[
                    ['high', '1600px'],
                    ['max', '2200px'],
                    ['ultra', '2800px'],
                  ]}
                  value={config.exportResolution}
                  onSelect={(v) => onChange({ exportResolution: v as ExportResolutionId })}
                />
                <SegmentGroup
                  label="ASPECT RATIO"
                  options={[
                    ['4:3', '4:3'],
                    ['16:9', '16:9'],
                    ['1:1', '1:1'],
                  ]}
                  value={config.aspectRatio}
                  onSelect={(v) => onChange({ aspectRatio: v as CameraAspectRatio })}
                />
                <SegmentGroup
                  label="SELF-TIMER"
                  options={[
                    ['0', 'OFF'],
                    ['3', '3S'],
                    ['5', '5S'],
                    ['10', '10S'],
                  ]}
                  value={String(config.timerSeconds)}
                  onSelect={(v) => onChange({ timerSeconds: Number(v) as TimerSeconds })}
                />
                <SegmentGroup
                  label="BATTERY SAVER DIM LEVEL"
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

              <Text style={styles.sectionLabel}>CAPTURE BEHAVIOUR</Text>
              <View style={styles.card}>
                <ToggleRow
                  label="Auto-Save to Phone Gallery"
                  value={config.autoSave}
                  onValueChange={(v) => onChange({ autoSave: v })}
                />
                <ToggleRow
                  label="Embed EXIF GPS Metadata"
                  value={config.embedExif}
                  onValueChange={(v) => onChange({ embedExif: v })}
                />
                <ToggleRow
                  label="Mirror Front Camera"
                  value={config.mirrorFront}
                  onValueChange={(v) => onChange({ mirrorFront: v })}
                />
                <ToggleRow
                  label="Shutter Sound"
                  value={config.shutterSound}
                  onValueChange={(v) => onChange({ shutterSound: v })}
                />
                <ToggleRow
                  label="Wait for GPS Lock"
                  value={config.waitForGps}
                  onValueChange={(v) => onChange({ waitForGps: v })}
                />
                <ToggleRow
                  label="Mute Video Audio"
                  value={config.muteVideo}
                  onValueChange={(v) => onChange({ muteVideo: v })}
                  last
                />
              </View>
              <Text style={styles.sectionLabel}>DEVELOPER & INFO</Text>
              <View style={styles.card}>
                <Pressable
                  onPress={() => setAboutOpen(true)}
                  style={[styles.toggleRow, { borderBottomWidth: 0 }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowLabel}>About GridProof & Arnav Khari</Text>
                    <Text style={styles.rowSublabel}>
                      Creator bio, architecture, feedback & version info
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={COLORS.textSecondary} />
                </Pressable>
              </View>
            </View>
          )}
        </ScrollView>

        <AboutModal visible={aboutOpen} onClose={() => setAboutOpen(false)} />
      </View>
    </Modal>
  );
};

interface SegmentGroupProps {
  label: string;
  options: readonly [string, string][];
  value: string;
  onSelect: (val: any) => void;
}

const SegmentGroup: React.FC<SegmentGroupProps> = ({
  label,
  options,
  value,
  onSelect,
}) => (
  <View style={{ marginBottom: 10 }}>
    <Text style={styles.microSubLabel}>{label}</Text>
    <View style={styles.inlineSegment}>
      {options.map(([optVal, optLabel]) => {
        const active = value === optVal;
        return (
          <Pressable
            key={optVal}
            onPress={() => onSelect(optVal)}
            style={[styles.segmentBtn, active && styles.segmentBtnActive]}
          >
            <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
              {optLabel}
            </Text>
          </Pressable>
        );
      })}
    </View>
  </View>
);

interface ToggleRowProps {
  label: string;
  sublabel?: string;
  value: boolean;
  onValueChange: (val: boolean) => void;
  last?: boolean;
}

const ToggleRow: React.FC<ToggleRowProps> = ({
  label,
  sublabel,
  value,
  onValueChange,
  last = false,
}) => (
  <View style={[styles.toggleRow, last && { borderBottomWidth: 0 }]}>
    <View style={{ flex: 1, paddingRight: 12 }}>
      <Text style={styles.rowLabel}>{label}</Text>
      {sublabel ? <Text style={styles.rowSublabel}>{sublabel}</Text> : null}
    </View>
    <Switch
      value={value}
      onValueChange={onValueChange}
      trackColor={{ false: '#2C2C32', true: 'rgba(229,159,42,0.52)' }}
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
    paddingBottom: 12,
    backgroundColor: '#101014',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  title: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: COLORS.textPrimary,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  resetBtn: {
    paddingVertical: 5,
    paddingHorizontal: 8,
  },
  resetText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: COLORS.textSecondary,
  },
  doneBtn: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.accent,
  },
  doneText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.black,
  },
  previewStage: {
    height: 224,
    marginHorizontal: 14,
    marginTop: 12,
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
    color: 'rgba(255,255,255,0.45)',
    backgroundColor: 'rgba(0,0,0,0.35)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 99,
    overflow: 'hidden',
  },
  tabBar: {
    flexDirection: 'row',
    gap: 4,
    marginHorizontal: 14,
    marginTop: 12,
    marginBottom: 8,
    padding: 4,
    borderRadius: 12,
    backgroundColor: '#151519',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  tabItem: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  tabItemActive: {
    backgroundColor: COLORS.accent,
  },
  tabText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.4,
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
    paddingTop: 4,
  },
  card: {
    borderRadius: 14,
    backgroundColor: '#151519',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
  },
  cardPad: {
    borderRadius: 14,
    backgroundColor: '#151519',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    padding: 12,
  },
  sectionLabel: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: COLORS.textSecondary,
    marginTop: 16,
    marginBottom: 8,
    marginLeft: 4,
  },
  microSubLabel: {
    fontFamily: FONTS.sansMedium,
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: COLORS.textMuted,
    marginBottom: 5,
    marginTop: 2,
  },
  quickActionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  quickActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: '#151519',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  quickActionText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: COLORS.textPrimary,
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
    marginTop: 2,
  },
  filterStrip: {
    marginBottom: 10,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: '#151519',
    marginRight: 6,
  },
  miniChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: '#0E0E12',
    marginRight: 6,
  },
  chipActive: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.accentDim,
  },
  chipText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.7,
    color: COLORS.textSecondary,
  },
  chipTextActive: {
    color: COLORS.accent,
  },
  formatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  formatRowActive: {
    backgroundColor: 'rgba(229,159,42,0.10)',
  },
  formatPreview: {
    fontFamily: FONTS.mono,
    fontSize: 12.5,
    color: COLORS.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  formatMeta: {
    fontFamily: FONTS.sans,
    fontSize: 10.5,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  inlineSegment: {
    flexDirection: 'row',
    gap: 5,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    backgroundColor: '#0E0E12',
    alignItems: 'center',
  },
  segmentBtnActive: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.accentDim,
  },
  segmentText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: COLORS.textSecondary,
  },
  segmentTextActive: {
    color: COLORS.accent,
  },
  templateGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  templateCard: {
    width: '48.7%',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    backgroundColor: '#151519',
  },
  templateCardActive: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.accentDim,
  },
  templateTitle: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: COLORS.textPrimary,
  },
  templateDesc: {
    fontFamily: FONTS.sans,
    fontSize: 10.5,
    color: COLORS.textSecondary,
    marginTop: 3,
  },
  posGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: 192,
    gap: 6,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    backgroundColor: '#151519',
  },
  posCell: {
    width: 52,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0E0E12',
  },
  posCellEmpty: {
    width: 52,
    height: 36,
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
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: COLORS.accent,
  },
  swatchRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 10,
  },
  swatchWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchWrapActive: {
    borderColor: COLORS.accent,
  },
  swatchDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  textInput: {
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    color: COLORS.textPrimary,
    backgroundColor: '#151519',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    marginTop: 10,
    marginBottom: 8,
  },
  resetSeqBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 7,
    marginTop: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: '#151519',
  },
  resetSeqText: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  logoPickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
  },
  logoPickerText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.textPrimary,
  },
  logoPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  logoThumb: {
    width: 48,
    height: 48,
    borderRadius: 8,
    backgroundColor: '#0E0E12',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  logoSizeRow: {
    flexDirection: 'row',
    marginTop: 6,
  },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  orderIndex: {
    fontFamily: FONTS.mono,
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.accent,
    width: 22,
  },
  orderLabel: {
    flex: 1,
    fontFamily: FONTS.sansMedium,
    fontSize: 12.5,
    color: COLORS.textPrimary,
    paddingRight: 8,
  },
  orderLiveText: {
    fontFamily: FONTS.mono,
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  orderSubText: {
    fontFamily: FONTS.sans,
    fontSize: 9.5,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  uploadInlineBtn: {
    marginBottom: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
    backgroundColor: COLORS.accentDim,
    paddingVertical: 10,
  },
  orderBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  orderBtn: {
    width: 30,
    height: 28,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: '#0E0E12',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanAssetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: COLORS.accent,
    marginBottom: 4,
  },
  scanAssetBtnText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.black,
  },
  profileAddRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  profileSaveBtn: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileSaveBtnText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: COLORS.black,
  },
  profileItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#0E0E12',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  profileItemName: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  profileItemMeta: {
    fontFamily: FONTS.sans,
    fontSize: 10,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
});
