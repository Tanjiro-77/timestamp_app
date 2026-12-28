import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  useWindowDimensions,
  Vibration,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { COLORS, FONTS, MAX_CHROME_FONT_SCALE, RADII } from '../theme/tokens';
import {
  ACCENT_SWATCHES,
  BG_COLORS,
  DEFAULT_ROW_ORDER,
  INK_SWATCHES,
  type BgColorId,
  type BorderStyleId,
  type BoxWidthPreset,
  type CornerLogoSource,
  type CornerPreset,
  type DateStyleId,
  type DefectStatusId,
  type FontFamilyId,
  type FontWeightId,
  type LetterSpacingId,
  type LogoSize,
  type MarginPreset,
  type PhotoPhaseId,
  type PlateStyle,
  type StampRowId,
  type TelemetrySnapshot,
  type TextAlignOverride,
  type WatermarkConfig,
  type WatermarkPosition,
  type WatermarkTemplate,
} from '../types/watermark';
import { getContrastTextColor, normalizeHex, pushRecentColor } from '../utils/color';
import { formatCoordinates, formatSimpleDateTime, SIMPLE_DATE_STYLES } from '../utils/formats';
import { pickCustomLogo } from '../utils/logoPicker';
import { ColorPickerModal, type ColorPickerMode } from './ColorPickerModal';
import { GlassPressable } from './GlassPressable';
import { StudioSlider } from './StudioSlider';

type QuickTab = 'FIELDS' | 'BOX' | 'TIME';

const ROW_LABELS: Record<StampRowId, string> = {
  header: 'Tag · Seq # · Status · Logo',
  project: 'Project / Site Name',
  asset: 'Asset ID · PTW · Emp ID',
  readings: 'Meter / Gauge Reading',
  datetime: 'Date & Time',
  divider: 'Divider Line',
  address: 'Address / Location',
  coords: 'GPS Coordinates',
  meta: 'Compass · Alt · Weather · ID',
  note: 'Custom Note',
  footer: 'Extra Footer Line',
};

const QUICK_POSITIONS: readonly (WatermarkPosition | null)[] = [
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

interface QuickFieldsSheetProps {
  visible: boolean;
  config: WatermarkConfig;
  telemetry: TelemetrySnapshot;
  onChange: (patch: Partial<WatermarkConfig>) => void;
  onRefreshGps: () => void;
  onStartScan: () => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

const PHASE_OPTIONS: readonly { id: PhotoPhaseId; label: string }[] = [
  { id: 'none', label: 'OFF' },
  { id: 'before', label: 'BEFORE' },
  { id: 'after', label: 'AFTER' },
  { id: 'defect', label: 'DEFECT' },
  { id: 'reading', label: 'READING' },
];

const DEFECT_OPTIONS: readonly { id: DefectStatusId; label: string; color: string }[] = [
  { id: 'none', label: 'OFF', color: COLORS.textSecondary },
  { id: 'ok', label: 'OK', color: '#22C55E' },
  { id: 'minor', label: 'CAT-III', color: '#38BDF8' },
  { id: 'major', label: 'CAT-II', color: '#F5A524' },
  { id: 'critical', label: 'CAT-I', color: '#EF4444' },
];

const READING_CHIPS: readonly { label: string; placeholder: string }[] = [
  { label: 'SF6', placeholder: '6.4 bar' },
  { label: 'OTI/WTI', placeholder: '58°C / 64°C' },
  { label: 'IR ΔT', placeholder: '+18°C' },
  { label: 'LA mA', placeholder: '0.82 mA' },
  { label: 'LOAD', placeholder: '398 kV · 420 A' },
  { label: 'EARTH Ω', placeholder: '0.42 Ω' },
];

const QUICK_NOTES = [
  'BEFORE',
  'AFTER',
  'EARTHING OK',
  'LOTO ON',
  'HOTSPOT',
  'OIL LEAK',
  'SEAL OK',
] as const;

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

interface FieldCardProps {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  enabled: boolean;
  onToggle: (val: boolean) => void;
  rightAction?: React.ReactNode;
  children?: React.ReactNode;
}

const FieldCard: React.FC<FieldCardProps> = ({
  icon,
  title,
  subtitle,
  enabled,
  onToggle,
  rightAction,
  children,
}) => (
  <View style={[styles.fieldCard, enabled && styles.fieldCardActive]}>
    <View style={styles.fieldHeader}>
      <View style={styles.fieldTitleGroup}>
        <View style={[styles.fieldIconBox, enabled && styles.fieldIconBoxActive]}>
          <Ionicons
            name={icon}
            size={15}
            color={enabled ? COLORS.accent : COLORS.textMuted}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text
            maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}
            style={[styles.fieldTitle, !enabled && { color: COLORS.textSecondary }]}
            numberOfLines={1}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text style={styles.fieldSubtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>
      <View style={styles.fieldHeaderRight}>
        {rightAction}
        <Switch
          value={enabled}
          onValueChange={(v) => {
            if (Platform.OS !== 'web') Vibration.vibrate(6);
            onToggle(v);
          }}
          trackColor={{ false: '#2C2C32', true: 'rgba(229,159,42,0.52)' }}
          thumbColor={enabled ? COLORS.accent : '#A0A0A8'}
        />
      </View>
    </View>
    {enabled && children ? <View style={styles.fieldBody}>{children}</View> : null}
  </View>
);

export const QuickFieldsSheet: React.FC<QuickFieldsSheetProps> = ({
  visible,
  config,
  telemetry,
  onChange,
  onRefreshGps,
  onStartScan,
  onOpenSettings,
  onClose,
}) => {
  const insets = useSafeInsets();
  const { height: winHeight } = useWindowDimensions();
  const [activeTab, setActiveTab] = useState<QuickTab>('FIELDS');
  const [colorPickerTarget, setColorPickerTarget] = useState<ColorPickerMode | null>(null);
  const backdropOp = useRef(new Animated.Value(0)).current;
  const sheetY = useRef(new Animated.Value(480)).current;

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

  const handleApplyColor = (hex: string) => {
    const recentColors = pushRecentColor(config.recentColors, hex);
    if (colorPickerTarget === 'accent') onChange({ accentColor: hex, recentColors });
    else if (colorPickerTarget === 'ink') onChange({ textColor: hex, recentColors });
    else if (colorPickerTarget === 'background') onChange({ bgColorHex: hex, recentColors });
  };

  useEffect(() => {
    if (!visible) return;
    backdropOp.setValue(0);
    sheetY.setValue(420);
    Animated.parallel([
      Animated.timing(backdropOp, {
        toValue: 1,
        duration: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.spring(sheetY, {
        toValue: 0,
        stiffness: 340,
        damping: 28,
        mass: 0.82,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start();
  }, [backdropOp, sheetY, visible]);

  const handleClose = () => {
    Animated.parallel([
      Animated.timing(backdropOp, {
        toValue: 0,
        duration: 130,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(sheetY, {
        toValue: 420,
        duration: 150,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start(() => onClose());
  };

  if (!visible) return null;

  const isTextOnly = config.plateStyle === 'none' || config.bgOpacity <= 0.01;
  const timePreview = formatSimpleDateTime(telemetry.now, {
    showDate: config.showDate ?? true,
    showTime: config.showTime ?? true,
    showSeconds: config.showSeconds ?? false,
    dateStyle: config.dateStyle ?? 'dmy_mon',
    clock12h: config.clock12h ?? true,
    prefix: config.datePrefix,
    suffix: config.dateSuffix,
  });

  const liveCoords = formatCoordinates(
    telemetry.latitude,
    telemetry.longitude,
    config.coordFormat,
    config.coordDecimals,
    config.showCoordLabels
  );
  const seqStr = `${config.sequencePrefix ?? '#'}${String(config.sequenceNumber).padStart(4, '0')}`;
  const hasAnyOverride =
    config.customAddress.trim().length > 0 || config.customCoordinates.trim().length > 0;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={styles.modalRoot}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Animated.View style={[styles.backdrop, { opacity: backdropOp }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
        </Animated.View>

        <Animated.View
          style={[
            styles.sheet,
            {
              maxHeight: Math.max(320, winHeight - Math.max(insets.top, 24) - 20),
              paddingBottom: Math.max(12, insets.bottom + 8),
              paddingLeft: insets.left,
              paddingRight: insets.right,
              transform: [{ translateY: sheetY }],
            },
          ]}
        >
          {/* Specular top glass rim + grabber */}
          <View pointerEvents="none" style={styles.specularRim} />
          <View style={styles.grabber} />

          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <View style={styles.titleRow}>
                <Text maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} style={styles.title}>
                  CUSTOMIZE BOX
                </Text>
                <View style={styles.seqChip}>
                  <Text style={styles.seqChipText}>{seqStr}</Text>
                </View>
              </View>
              <Text style={styles.subtitle}>
                Edit text, background, opacity, colors &amp; time live
              </Text>
            </View>
            <Pressable
              onPress={() => {
                onClose();
                onStartScan();
              }}
              style={styles.qrBtn}
              hitSlop={6}
            >
              <Ionicons name="qr-code-outline" size={14} color={COLORS.accent} />
              <Text maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} style={styles.qrBtnText}>
                SCAN
              </Text>
            </Pressable>
            <Pressable onPress={handleClose} style={styles.closeBtn} hitSlop={8}>
              <Ionicons name="close" size={19} color={COLORS.textPrimary} />
            </Pressable>
          </View>

          {/* 3-Tab Switcher inside 3-dot Sheet */}
          <View style={styles.tabBar}>
            {(
              [
                ['FIELDS', 'TEXT & FIELDS'],
                ['BOX', 'BOX & STYLE'],
                ['TIME', 'TIME & DATA'],
              ] as [QuickTab, string][]
            ).map(([id, label]) => {
              const active = activeTab === id;
              return (
                <Pressable
                  key={id}
                  onPress={() => setActiveTab(id)}
                  style={[styles.tabPill, active && styles.tabPillActive]}
                >
                  <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}
                    style={[styles.tabPillText, active && styles.tabPillTextActive]}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Scrollable All-Fields / Box / Time Editor */}
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {activeTab === 'FIELDS' && (
              <>
            {/* Quick GPS Status Bar */}
            <View style={styles.gpsBar}>
              <View style={styles.gpsInfo}>
                <View
                  style={[
                    styles.gpsDot,
                    {
                      backgroundColor:
                        telemetry.locationStatus === 'locked'
                          ? COLORS.ok
                          : telemetry.locationStatus === 'acquiring'
                            ? COLORS.warn
                            : COLORS.error,
                    },
                  ]}
                />
                <Text style={styles.gpsBarText} numberOfLines={1}>
                  {telemetry.address || liveCoords || 'GPS acquiring...'}
                </Text>
              </View>
              <Pressable
                onPress={onRefreshGps}
                style={styles.miniActionBtn}
                hitSlop={6}
              >
                <Ionicons name="locate-outline" size={13} color={COLORS.accent} />
                <Text style={styles.miniActionText}>REFRESH</Text>
              </Pressable>
              {hasAnyOverride && (
                <Pressable
                  onPress={() => onChange({ customAddress: '', customCoordinates: '' })}
                  style={[styles.miniActionBtn, styles.clearOverrideBtn]}
                  hitSlop={6}
                >
                  <Text style={[styles.miniActionText, { color: COLORS.ok }]}>LIVE</Text>
                </Pressable>
              )}
            </View>

            {/* 1. Location / Address */}
            <FieldCard
              icon="location-outline"
              title="Location / Address"
              subtitle={
                config.customAddress.trim()
                  ? 'Custom override active'
                  : telemetry.address || 'Auto from GPS'
              }
              enabled={config.showAddress}
              onToggle={(v) => onChange({ showAddress: v })}
              rightAction={
                config.customAddress.trim() ? (
                  <Pressable
                    onPress={() => onChange({ customAddress: '' })}
                    style={styles.useGpsPill}
                    hitSlop={6}
                  >
                    <Text style={styles.useGpsText}>USE GPS</Text>
                  </Pressable>
                ) : null
              }
            >
              <TextInput
                value={config.customAddress}
                onChangeText={(t) => onChange({ customAddress: t })}
                placeholder={telemetry.address || 'Type custom location or leave blank for GPS...'}
                placeholderTextColor={COLORS.textMuted}
                style={styles.input}
                returnKeyType="done"
              />
            </FieldCard>

            {/* 2. Coordinates */}
            <FieldCard
              icon="navigate-outline"
              title="GPS Coordinates"
              subtitle={
                config.customCoordinates.trim()
                  ? 'Custom override active'
                  : liveCoords || 'Waiting for GPS fix'
              }
              enabled={config.showCoordinates}
              onToggle={(v) => onChange({ showCoordinates: v })}
              rightAction={
                config.customCoordinates.trim() ? (
                  <Pressable
                    onPress={() => onChange({ customCoordinates: '' })}
                    style={styles.useGpsPill}
                    hitSlop={6}
                  >
                    <Text style={styles.useGpsText}>USE GPS</Text>
                  </Pressable>
                ) : null
              }
            >
              <TextInput
                value={config.customCoordinates}
                onChangeText={(t) => onChange({ customCoordinates: t })}
                placeholder={liveCoords || 'e.g. 29.0642°N, 77.7058°E (blank = live GPS)'}
                placeholderTextColor={COLORS.textMuted}
                style={styles.input}
                returnKeyType="done"
              />
            </FieldCard>

            {/* 3. Site / Project Name */}
            <FieldCard
              icon="business-outline"
              title="Site / Project Name"
              enabled={config.showProjectName}
              onToggle={(v) => onChange({ showProjectName: v })}
            >
              <TextInput
                value={config.projectName}
                onChangeText={(t) => onChange({ projectName: t })}
                placeholder="e.g. 765/400kV Mataur Substation"
                placeholderTextColor={COLORS.textMuted}
                style={styles.input}
                returnKeyType="done"
              />
            </FieldCard>

            {/* 4. Asset / Bay / Tower ID */}
            <FieldCard
              icon="flash-outline"
              title="Asset / Bay / Tower ID"
              enabled={config.showAssetTag}
              onToggle={(v) => onChange({ showAssetTag: v })}
            >
              <View style={styles.rowInputs}>
                <TextInput
                  value={config.assetPrefix}
                  onChangeText={(t) => onChange({ assetPrefix: t })}
                  placeholder="ASSET"
                  placeholderTextColor={COLORS.textMuted}
                  style={[styles.input, { flex: 0.36 }]}
                />
                <TextInput
                  value={config.assetTag}
                  onChangeText={(t) => onChange({ assetTag: t })}
                  placeholder="ICT-1 / Bay 704 / T-42"
                  placeholderTextColor={COLORS.textMuted}
                  style={[styles.input, { flex: 0.64 }]}
                />
              </View>
            </FieldCard>

            {/* 5. Substation Reading */}
            <FieldCard
              icon="speedometer-outline"
              title="Meter / IR / SF6 Reading"
              enabled={config.showReadings}
              onToggle={(v) => onChange({ showReadings: v })}
            >
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {READING_CHIPS.map((c) => {
                  const active = config.readingLabel === c.label;
                  return (
                    <Pressable
                      key={c.label}
                      onPress={() => onChange({ readingLabel: c.label })}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {c.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              <View style={styles.rowInputs}>
                <TextInput
                  value={config.readingLabel}
                  onChangeText={(t) => onChange({ readingLabel: t })}
                  placeholder="SF6"
                  placeholderTextColor={COLORS.textMuted}
                  style={[styles.input, { flex: 0.34 }]}
                />
                <TextInput
                  value={config.readingValue}
                  onChangeText={(t) => onChange({ readingValue: t })}
                  placeholder="6.4 bar / 58°C"
                  placeholderTextColor={COLORS.textMuted}
                  style={[styles.input, { flex: 0.66 }]}
                />
              </View>
            </FieldCard>

            {/* 6. PTW / Permit # */}
            <FieldCard
              icon="shield-checkmark-outline"
              title="PTW / Permit Number"
              enabled={config.showPtwNumber}
              onToggle={(v) => onChange({ showPtwNumber: v })}
            >
              <TextInput
                value={config.ptwNumber}
                onChangeText={(t) => onChange({ ptwNumber: t })}
                placeholder="e.g. PTW-2026-041"
                placeholderTextColor={COLORS.textMuted}
                style={styles.input}
                returnKeyType="done"
              />
            </FieldCard>

            {/* 7. Phase & Defect Status */}
            <View style={styles.fieldCard}>
              <Text style={styles.sectionMiniLabel}>INSPECTION PHASE</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {PHASE_OPTIONS.map((p) => {
                  const active = config.photoPhase === p.id;
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() => onChange({ photoPhase: p.id })}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {p.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Text style={[styles.sectionMiniLabel, { marginTop: 10 }]}>
                DEFECT PRIORITY
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {DEFECT_OPTIONS.map((d) => {
                  const active = config.defectStatus === d.id;
                  return (
                    <Pressable
                      key={d.id}
                      onPress={() => onChange({ defectStatus: d.id })}
                      style={[
                        styles.chip,
                        active && {
                          backgroundColor: d.color,
                          borderColor: d.color,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          active && { color: d.id === 'critical' ? '#FFFFFF' : '#08090C' },
                        ]}
                      >
                        {d.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            {/* 8. Inspector / Engineer */}
            <FieldCard
              icon="person-outline"
              title="Inspector / Engineer"
              enabled={config.showInspector}
              onToggle={(v) => onChange({ showInspector: v })}
            >
              <View style={styles.rowInputs}>
                <TextInput
                  value={config.inspectorPrefix}
                  onChangeText={(t) => onChange({ inspectorPrefix: t })}
                  placeholder="EMP"
                  placeholderTextColor={COLORS.textMuted}
                  style={[styles.input, { flex: 0.34 }]}
                />
                <TextInput
                  value={config.inspectorName}
                  onChangeText={(t) => onChange({ inspectorName: t })}
                  placeholder="Name / Emp ID"
                  placeholderTextColor={COLORS.textMuted}
                  style={[styles.input, { flex: 0.66 }]}
                />
              </View>
            </FieldCard>

            {/* 9. Quick Note / Tag */}
            <FieldCard
              icon="pricetag-outline"
              title="Note / Status Tag"
              enabled={config.showNoteLabel}
              onToggle={(v) => onChange({ showNoteLabel: v })}
            >
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {QUICK_NOTES.map((note) => {
                  const active = config.noteLabel === note;
                  return (
                    <Pressable
                      key={note}
                      onPress={() => onChange({ noteLabel: note })}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {note}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              <TextInput
                value={config.noteLabel}
                onChangeText={(t) => onChange({ noteLabel: t })}
                placeholder="Type any custom tag or remark..."
                placeholderTextColor={COLORS.textMuted}
                style={styles.input}
                returnKeyType="done"
              />
            </FieldCard>

            {/* 10. Custom Text Line */}
            <FieldCard
              icon="text-outline"
              title="Custom Line"
              enabled={config.showCustomText}
              onToggle={(v) => onChange({ showCustomText: v })}
            >
              <TextInput
                value={config.customText}
                onChangeText={(t) => onChange({ customText: t })}
                placeholder="e.g. Feeder Bay Inspection — Shift A"
                placeholderTextColor={COLORS.textMuted}
                style={styles.input}
                returnKeyType="done"
              />
            </FieldCard>

            {/* 11. Extra Footer Line */}
            <FieldCard
              icon="document-text-outline"
              title="Extra Footer Line"
              enabled={config.showExtraFooter}
              onToggle={(v) => onChange({ showExtraFooter: v })}
            >
              <TextInput
                value={config.extraFooterText}
                onChangeText={(t) => onChange({ extraFooterText: t })}
                placeholder="e.g. Verified for O&M Log"
                placeholderTextColor={COLORS.textMuted}
                style={styles.input}
                returnKeyType="done"
              />
            </FieldCard>

            {/* 12. Sequence Counter */}
            <FieldCard
              icon="list-outline"
              title="Sequence Counter"
              subtitle={`Next capture: ${seqStr}`}
              enabled={config.showSequenceNumber}
              onToggle={(v) => onChange({ showSequenceNumber: v })}
            >
              <View style={styles.seqRow}>
                <TextInput
                  value={config.sequencePrefix}
                  onChangeText={(t) => onChange({ sequencePrefix: t })}
                  placeholder="#"
                  placeholderTextColor={COLORS.textMuted}
                  style={[styles.input, { flex: 1 }]}
                />
                <View style={styles.stepper}>
                  <Pressable
                    onPress={() =>
                      onChange({ sequenceNumber: Math.max(1, config.sequenceNumber - 1) })
                    }
                    style={styles.stepBtn}
                    hitSlop={6}
                  >
                    <Ionicons name="remove" size={16} color={COLORS.textPrimary} />
                  </Pressable>
                  <Text style={styles.stepValue}>
                    {String(config.sequenceNumber).padStart(4, '0')}
                  </Text>
                  <Pressable
                    onPress={() => onChange({ sequenceNumber: config.sequenceNumber + 1 })}
                    style={styles.stepBtn}
                    hitSlop={6}
                  >
                    <Ionicons name="add" size={16} color={COLORS.accent} />
                  </Pressable>
                </View>
              </View>
            </FieldCard>

            {/* 13. Custom Logo (Corner & Stamp Card) */}
            <FieldCard
              icon="image-outline"
              title="Custom Logo"
              subtitle={
                config.logoUri
                  ? 'Custom logo uploaded'
                  : config.showCornerLogo
                    ? `Corner: ${config.cornerLogoSource.toUpperCase()}`
                    : 'Upload PNG/JPG or show corner badge'
              }
              enabled={config.showCornerLogo || Boolean(config.logoUri)}
              onToggle={(v) => {
                if (!v) {
                  onChange({ showCornerLogo: false, logoUri: null });
                } else {
                  onChange({ showCornerLogo: true });
                }
              }}
            >
              <View style={styles.chipRow}>
                {([
                  ['emblem', 'EMBLEM'],
                  ['banner', 'WORDMARK'],
                  ['custom', 'CUSTOM'],
                ] as [CornerLogoSource, string][]).map(([src, label]) => {
                  const active = config.cornerLogoSource === src;
                  return (
                    <Pressable
                      key={src}
                      onPress={() => {
                        onChange({ showCornerLogo: true, cornerLogoSource: src });
                        if (src === 'custom' && !config.logoUri) {
                          void pickCustomLogo(config.logoUri).then((uri) => {
                            if (uri) onChange({ logoUri: uri, showCornerLogo: true, cornerLogoSource: 'custom' });
                          });
                        }
                      }}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text
                        maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}
                        style={[styles.chipText, active && styles.chipTextActive]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.logoActionRow}>
                {config.logoUri ? (
                  <Image
                    source={{ uri: config.logoUri }}
                    style={styles.logoMiniThumb}
                    resizeMode="contain"
                    fadeDuration={0}
                  />
                ) : null}
                <Pressable
                  onPress={() => {
                    void pickCustomLogo(config.logoUri).then((uri) => {
                      if (uri) {
                        onChange({
                          logoUri: uri,
                          showCornerLogo: true,
                          cornerLogoSource: 'custom',
                        });
                      }
                    });
                  }}
                  style={styles.logoUploadBtn}
                >
                  <Ionicons name="cloud-upload-outline" size={15} color={COLORS.accent} />
                  <Text
                    maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}
                    style={styles.logoUploadText}
                  >
                    {config.logoUri ? 'CHANGE LOGO' : 'UPLOAD CUSTOM LOGO'}
                  </Text>
                </Pressable>
                {config.logoUri ? (
                  <Pressable
                    onPress={() => onChange({ logoUri: null })}
                    style={styles.logoDeleteBtn}
                    hitSlop={6}
                  >
                    <Ionicons name="trash-outline" size={16} color={COLORS.error} />
                  </Pressable>
                ) : null}
              </View>

              <View style={styles.chipRow}>
                {([
                  ['sm', 'SIZE S'],
                  ['md', 'SIZE M'],
                  ['lg', 'SIZE L'],
                ] as [LogoSize, string][]).map(([sz, label]) => {
                  const active = config.cornerLogoSize === sz;
                  return (
                    <Pressable
                      key={sz}
                      onPress={() => onChange({ cornerLogoSize: sz, logoSize: sz })}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text
                        maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}
                        style={[styles.chipText, active && styles.chipTextActive]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </FieldCard>
              </>
            )}

            {activeTab === 'BOX' && (
              <>
                {/* 1-Tap Text Only vs Box */}
                <View style={styles.rowInputs}>
                  <Pressable
                    onPress={() =>
                      onChange({
                        plateStyle: 'none',
                        bgOpacity: 0,
                        borderStyle: 'none',
                        showAccentBar: false,
                        showDivider: false,
                        showBadgePills: false,
                      })
                    }
                    style={[styles.modeCardBtn, isTextOnly && styles.modeCardBtnActive]}
                  >
                    <Ionicons
                      name="text-outline"
                      size={15}
                      color={isTextOnly ? COLORS.black : COLORS.accent}
                    />
                    <Text
                      style={[
                        styles.modeCardText,
                        isTextOnly && { color: COLORS.black },
                      ]}
                    >
                      TEXT ONLY
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      onChange({
                        plateStyle: 'glass',
                        bgOpacity: config.bgOpacity > 0.05 ? config.bgOpacity : 0.72,
                        borderStyle: 'subtle',
                        showAccentBar: true,
                        showDivider: true,
                        showBadgePills: true,
                      })
                    }
                    style={[styles.modeCardBtn, !isTextOnly && styles.modeCardBtnActive]}
                  >
                    <Ionicons
                      name="square-outline"
                      size={15}
                      color={!isTextOnly ? COLORS.black : COLORS.textSecondary}
                    />
                    <Text
                      style={[
                        styles.modeCardText,
                        !isTextOnly && { color: COLORS.black },
                      ]}
                    >
                      SHOW BOX
                    </Text>
                  </Pressable>
                </View>

                {/* Background & Opacity */}
                <View style={styles.fieldCard}>
                  <Text style={styles.sectionMiniLabel}>BOX FILL &amp; TRANSPARENCY</Text>
                  <View style={styles.segRow}>
                    {(
                      [
                        ['none', 'NO BOX'],
                        ['glass', 'SEE-THRU'],
                        ['plate', 'SOLID'],
                      ] as [PlateStyle, string][]
                    ).map(([id, lbl]) => {
                      const active = config.plateStyle === id;
                      return (
                        <Pressable
                          key={id}
                          onPress={() =>
                            onChange({
                              plateStyle: id,
                              bgOpacity:
                                id === 'none'
                                  ? 0
                                  : id === 'plate'
                                    ? 1
                                    : config.bgOpacity <= 0.01 || config.bgOpacity >= 0.99
                                      ? 0.72
                                      : config.bgOpacity,
                            })
                          }
                          style={[styles.segBtn, active && styles.segBtnActive]}
                        >
                          <Text style={[styles.segText, active && styles.segTextActive]}>
                            {lbl}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <View style={{ marginTop: 10 }}>
                    <StudioSlider
                      label="BOX BACKGROUND TRANSPARENCY"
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
                      label="WHOLE STAMP VISIBILITY (BOX + TEXT)"
                      value={config.opacity}
                      min={0.15}
                      max={1}
                      step={0.01}
                      formatValue={(v) => `${Math.round(v * 100)}%`}
                      onChange={(v) => onChange({ opacity: v })}
                    />
                  </View>

                  {!isTextOnly && (
                    <>
                      <View style={styles.colorRowHead}>
                        <Text style={styles.sectionMiniLabel}>BACKGROUND COLOR</Text>
                        <Text style={styles.hexBadge}>{activeBgHex}</Text>
                      </View>
                      <View style={styles.segRow}>
                        {(Object.keys(BG_COLORS) as BgColorId[]).map((id) => {
                          const active = !config.bgColorHex && config.bgColor === id;
                          return (
                            <Pressable
                              key={id}
                              onPress={() => onChange({ bgColor: id, bgColorHex: null })}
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
                        style={styles.anyColorWide}
                      >
                        <LinearGradient
                          colors={['#EF4444', '#F5A524', '#22C55E', '#38BDF8', '#A855F7']}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                          style={styles.rainbowDot}
                        />
                        <Text style={styles.anyColorWideText}>PICK ANY BACKGROUND COLOR</Text>
                        <View style={[styles.colorMiniChip, { backgroundColor: activeBgHex }]} />
                      </Pressable>
                    </>
                  )}
                </View>

                {/* Text & Accent Colors */}
                <View style={styles.fieldCard}>
                  <View style={styles.colorRowHead}>
                    <Text style={styles.sectionMiniLabel}>ALL TEXT COLOR (DATE, GPS, TAGS)</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Pressable
                        onPress={() => onChange({ textColor: getContrastTextColor(activeBgHex) })}
                        style={styles.autoPill}
                      >
                        <Text style={styles.autoPillText}>AUTO</Text>
                      </Pressable>
                      <Text style={styles.hexBadge}>{config.textColor.toUpperCase()}</Text>
                    </View>
                  </View>
                  <View style={styles.swatchWrapRow}>
                    {INK_SWATCHES.map((sw) => (
                      <Pressable
                        key={sw.id}
                        onPress={() => onChange({ textColor: sw.color })}
                        style={[
                          styles.quickSwatch,
                          { backgroundColor: sw.color },
                          config.textColor.toUpperCase() === sw.color.toUpperCase() &&
                            styles.quickSwatchActive,
                        ]}
                      />
                    ))}
                    <Pressable
                      onPress={() => setColorPickerTarget('ink')}
                      style={styles.anySwatchBtn}
                    >
                      <LinearGradient
                        colors={['#EF4444', '#F5A524', '#22C55E', '#38BDF8', '#A855F7']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.rainbowDot}
                      />
                      <Text style={styles.anySwatchText}>ANY</Text>
                    </Pressable>
                  </View>

                  <View style={[styles.colorRowHead, { marginTop: 10 }]}>
                    <Text style={styles.sectionMiniLabel}>SIDE BAR &amp; BORDER COLOR</Text>
                    <Text style={styles.hexBadge}>{config.accentColor.toUpperCase()}</Text>
                  </View>
                  <View style={styles.swatchWrapRow}>
                    {ACCENT_SWATCHES.map((sw) => (
                      <Pressable
                        key={sw.id}
                        onPress={() => onChange({ accentColor: sw.color })}
                        style={[
                          styles.quickSwatch,
                          { backgroundColor: sw.color },
                          config.accentColor.toUpperCase() === sw.color.toUpperCase() &&
                            styles.quickSwatchActive,
                        ]}
                      />
                    ))}
                    <Pressable
                      onPress={() => setColorPickerTarget('accent')}
                      style={styles.anySwatchBtn}
                    >
                      <LinearGradient
                        colors={['#EF4444', '#F5A524', '#22C55E', '#38BDF8', '#A855F7']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.rainbowDot}
                      />
                      <Text style={styles.anySwatchText}>ANY</Text>
                    </Pressable>
                  </View>
                </View>

                {/* Font, Size, Alignment & Template */}
                <View style={styles.fieldCard}>
                  <Text style={styles.sectionMiniLabel}>FONT &amp; TEXT SIZE</Text>
                  <View style={[styles.segRow, { marginBottom: 10 }]}>
                    {(
                      [
                        ['mono', 'MONO'],
                        ['sans', 'SANS'],
                        ['serif', 'SERIF'],
                        ['condensed', 'COND'],
                      ] as [FontFamilyId, string][]
                    ).map(([id, lbl]) => {
                      const active = config.fontFamily === id;
                      return (
                        <Pressable
                          key={id}
                          onPress={() => onChange({ fontFamily: id })}
                          style={[styles.segBtn, active && styles.segBtnActive]}
                        >
                          <Text style={[styles.segText, active && styles.segTextActive]}>
                            {lbl}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <StudioSlider
                    label="TEXT SIZE"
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
                    min={0.65}
                    max={1.6}
                    step={0.02}
                    formatValue={(v) => `${Math.round(v * 100)}%`}
                    onChange={(v) => onChange({ fontScaleCustom: v })}
                  />

                  <View style={[styles.segRow, { marginBottom: 8 }]}>
                    {(
                      [
                        ['normal', 'REG'],
                        ['bold', 'BOLD'],
                      ] as [FontWeightId, string][]
                    ).map(([id, lbl]) => (
                      <Pressable
                        key={id}
                        onPress={() => onChange({ fontWeight: id })}
                        style={[styles.segBtn, config.fontWeight === id && styles.segBtnActive]}
                      >
                        <Text
                          style={[
                            styles.segText,
                            config.fontWeight === id && styles.segTextActive,
                          ]}
                        >
                          {lbl}
                        </Text>
                      </Pressable>
                    ))}
                    {(
                      [
                        ['tight', 'TIGHT'],
                        ['normal', 'NORM'],
                        ['wide', 'WIDE'],
                      ] as [LetterSpacingId, string][]
                    ).map(([id, lbl]) => (
                      <Pressable
                        key={id}
                        onPress={() => onChange({ letterSpacing: id })}
                        style={[styles.segBtn, config.letterSpacing === id && styles.segBtnActive]}
                      >
                        <Text
                          style={[
                            styles.segText,
                            config.letterSpacing === id && styles.segTextActive,
                          ]}
                        >
                          {lbl}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  <Text style={styles.sectionMiniLabel}>TEMPLATE &amp; ALIGN</Text>
                  <View style={[styles.segRow, { marginBottom: 8 }]}>
                    {(
                      [
                        ['card', 'CARD'],
                        ['technical', 'BAR'],
                        ['minimal', 'MINIMAL'],
                        ['classic', 'CLASSIC'],
                      ] as [WatermarkTemplate, string][]
                    ).map(([id, lbl]) => (
                      <Pressable
                        key={id}
                        onPress={() => onChange({ template: id })}
                        style={[styles.segBtn, config.template === id && styles.segBtnActive]}
                      >
                        <Text
                          style={[styles.segText, config.template === id && styles.segTextActive]}
                        >
                          {lbl}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <View style={styles.segRow}>
                    {(
                      [
                        ['auto', 'AUTO'],
                        ['left', 'LEFT'],
                        ['center', 'CTR'],
                        ['right', 'RIGHT'],
                      ] as [TextAlignOverride, string][]
                    ).map(([id, lbl]) => (
                      <Pressable
                        key={id}
                        onPress={() => onChange({ textAlign: id })}
                        style={[styles.segBtn, config.textAlign === id && styles.segBtnActive]}
                      >
                        <Text
                          style={[styles.segText, config.textAlign === id && styles.segTextActive]}
                        >
                          {lbl}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>

                {/* Position & Shape */}
                <View style={styles.fieldCard}>
                  <Text style={styles.sectionMiniLabel}>POSITION ON PHOTO</Text>
                  <View style={styles.posGrid}>
                    {QUICK_POSITIONS.map((pos, idx) => {
                      if (!pos) return <View key={`e-${idx}`} style={styles.posCellEmpty} />;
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

                  <Text style={[styles.sectionMiniLabel, { marginTop: 10 }]}>
                    BORDER, CORNERS, PADDING &amp; WIDTH
                  </Text>
                  <View style={[styles.segRow, { marginBottom: 6 }]}>
                    {(
                      [
                        ['none', 'NO BDR'],
                        ['subtle', 'SUBTLE'],
                        ['accent', 'ACCENT'],
                        ['solid', 'SOLID'],
                      ] as [BorderStyleId, string][]
                    ).map(([id, lbl]) => (
                      <Pressable
                        key={id}
                        onPress={() => onChange({ borderStyle: id })}
                        style={[styles.segBtn, config.borderStyle === id && styles.segBtnActive]}
                      >
                        <Text
                          style={[styles.segText, config.borderStyle === id && styles.segTextActive]}
                        >
                          {lbl}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <View style={[styles.segRow, { marginBottom: 6 }]}>
                    {(
                      [
                        ['sharp', 'SHARP'],
                        ['soft', 'SOFT'],
                        ['round', 'ROUND'],
                      ] as [CornerPreset, string][]
                    ).map(([id, lbl]) => (
                      <Pressable
                        key={id}
                        onPress={() => onChange({ cornerPreset: id })}
                        style={[styles.segBtn, config.cornerPreset === id && styles.segBtnActive]}
                      >
                        <Text
                          style={[styles.segText, config.cornerPreset === id && styles.segTextActive]}
                        >
                          {lbl}
                        </Text>
                      </Pressable>
                    ))}
                    {(
                      [
                        ['compact', 'TIGHT'],
                        ['normal', 'NORM'],
                        ['spacious', 'ROOMY'],
                      ] as [MarginPreset, string][]
                    ).map(([id, lbl]) => (
                      <Pressable
                        key={id}
                        onPress={() => onChange({ boxPadding: id })}
                        style={[
                          styles.segBtn,
                          (config.boxPadding ?? 'normal') === id && styles.segBtnActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.segText,
                            (config.boxPadding ?? 'normal') === id && styles.segTextActive,
                          ]}
                        >
                          {lbl}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <View style={styles.segRow}>
                    {(
                      [
                        ['narrow', 'SMALL'],
                        ['normal', 'NORMAL'],
                        ['wide', 'WIDE'],
                        ['full', 'FULL'],
                      ] as [BoxWidthPreset, string][]
                    ).map(([id, lbl]) => (
                      <Pressable
                        key={id}
                        onPress={() => onChange({ boxWidth: id })}
                        style={[
                          styles.segBtn,
                          (config.boxWidth ?? 'normal') === id && styles.segBtnActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.segText,
                            (config.boxWidth ?? 'normal') === id && styles.segTextActive,
                          ]}
                        >
                          {lbl}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>

                {/* Box Lines, Badges & Shadow */}
                <View style={styles.fieldCard}>
                  <Text style={styles.sectionMiniLabel}>BOX DETAILS &amp; SHADOW</Text>
                  {(
                    [
                      ['Side Color Bar', config.showAccentBar, (v: boolean) => onChange({ showAccentBar: v })],
                      ['Line Between Time & Address', config.showDivider ?? true, (v: boolean) => onChange({ showDivider: v })],
                      ['Mini Boxes Around #0001 / OK / NET', config.showBadgePills ?? true, (v: boolean) => onChange({ showBadgePills: v })],
                      ['Show NET Badge', config.showNetBadge ?? true, (v: boolean) => onChange({ showNetBadge: v })],
                      ['Show Tamper Alert', config.showTamperBadge, (v: boolean) => onChange({ showTamperBadge: v })],
                      ['Text Shadow', config.textShadow, (v: boolean) => onChange({ textShadow: v })],
                    ] as const
                  ).map(([lbl, val, setter]) => (
                    <View key={lbl} style={styles.miniToggleRow}>
                      <Text style={styles.miniToggleLabel}>{lbl}</Text>
                      <Switch
                        value={val}
                        onValueChange={setter}
                        trackColor={{ false: '#2C2C32', true: 'rgba(229,159,42,0.52)' }}
                        thumbColor={val ? COLORS.accent : '#A0A0A8'}
                      />
                    </View>
                  ))}
                  {config.textShadow && (
                    <View style={{ marginTop: 6 }}>
                      <StudioSlider
                        label="SHADOW STRENGTH"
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
              </>
            )}

            {activeTab === 'TIME' && (
              <>
                <View style={styles.fieldCard}>
                  <Text style={styles.sectionMiniLabel}>SIMPLE DATE &amp; TIME</Text>
                  <View style={styles.timePreviewPill}>
                    <Text style={styles.timePreviewText}>
                      {timePreview || '(Hidden)'}
                    </Text>
                  </View>
                  {(
                    [
                      ['Show Date & Time', config.showDateTime, (v: boolean) => onChange({ showDateTime: v })],
                      ['Show Date', config.showDate ?? true, (v: boolean) => onChange({ showDate: v })],
                      ['Show Time', config.showTime ?? true, (v: boolean) => onChange({ showTime: v })],
                      ['Show Seconds', config.showSeconds ?? false, (v: boolean) => onChange({ showSeconds: v, showMilliseconds: false })],
                    ] as const
                  ).map(([lbl, val, setter]) => (
                    <View key={lbl} style={styles.miniToggleRow}>
                      <Text style={styles.miniToggleLabel}>{lbl}</Text>
                      <Switch
                        value={val}
                        onValueChange={setter}
                        trackColor={{ false: '#2C2C32', true: 'rgba(229,159,42,0.52)' }}
                        thumbColor={val ? COLORS.accent : '#A0A0A8'}
                      />
                    </View>
                  ))}
                  <View style={[styles.segRow, { marginTop: 8, marginBottom: 8 }]}>
                    <Pressable
                      onPress={() => onChange({ clock12h: true })}
                      style={[styles.segBtn, (config.clock12h ?? true) && styles.segBtnActive]}
                    >
                      <Text style={[styles.segText, (config.clock12h ?? true) && styles.segTextActive]}>
                        12H AM/PM
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => onChange({ clock12h: false })}
                      style={[styles.segBtn, !(config.clock12h ?? true) && styles.segBtnActive]}
                    >
                      <Text style={[styles.segText, !(config.clock12h ?? true) && styles.segTextActive]}>
                        24H
                      </Text>
                    </Pressable>
                  </View>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.chipRow}
                  >
                    {SIMPLE_DATE_STYLES.map((st) => {
                      const active = (config.dateStyle ?? 'dmy_mon') === st.id;
                      return (
                        <Pressable
                          key={st.id}
                          onPress={() => onChange({ dateStyle: st.id as DateStyleId })}
                          style={[styles.chip, active && styles.chipActive]}
                        >
                          <Text style={[styles.chipText, active && styles.chipTextActive]}>
                            {st.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                  <View style={[styles.rowInputs, { marginTop: 8 }]}>
                    <TextInput
                      value={config.datePrefix}
                      onChangeText={(t) => onChange({ datePrefix: t })}
                      placeholder="Prefix (DATE:)"
                      placeholderTextColor={COLORS.textMuted}
                      style={[styles.input, { flex: 1 }]}
                    />
                    <TextInput
                      value={config.dateSuffix}
                      onChangeText={(t) => onChange({ dateSuffix: t })}
                      placeholder="Suffix (IST)"
                      placeholderTextColor={COLORS.textMuted}
                      style={[styles.input, { flex: 1 }]}
                    />
                  </View>
                </View>

                <View style={styles.fieldCard}>
                  <Text style={styles.sectionMiniLabel}>EXTRA TELEMETRY IN BOX</Text>
                  {(
                    [
                      ['Compass Heading', config.showCompass, (v: boolean) => onChange({ showCompass: v })],
                      ['Altitude', config.showAltitude, (v: boolean) => onChange({ showAltitude: v })],
                      ['Speed', config.showSpeed, (v: boolean) => onChange({ showSpeed: v })],
                      ['GPS Accuracy (±m)', config.showAccuracy, (v: boolean) => onChange({ showAccuracy: v })],
                      ['Live Weather', config.showWeather, (v: boolean) => onChange({ showWeather: v })],
                      ['Audit Verify Code (ID-XXXXXX)', config.showVerifyCode, (v: boolean) => onChange({ showVerifyCode: v })],
                    ] as const
                  ).map(([lbl, val, setter]) => (
                    <View key={lbl} style={styles.miniToggleRow}>
                      <Text style={styles.miniToggleLabel}>{lbl}</Text>
                      <Switch
                        value={val}
                        onValueChange={setter}
                        trackColor={{ false: '#2C2C32', true: 'rgba(229,159,42,0.52)' }}
                        thumbColor={val ? COLORS.accent : '#A0A0A8'}
                      />
                    </View>
                  ))}
                </View>

                <View style={styles.fieldCard}>
                  <View style={styles.colorRowHead}>
                    <Text style={styles.sectionMiniLabel}>LINE ORDER (TOP → BOTTOM)</Text>
                    <Pressable
                      onPress={() => onChange({ rowOrder: [...DEFAULT_ROW_ORDER] })}
                      style={styles.autoPill}
                    >
                      <Text style={styles.autoPillText}>RESET</Text>
                    </Pressable>
                  </View>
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
                      <View key={rowId} style={styles.orderMiniRow}>
                        <Text style={styles.orderMiniIdx}>{idx + 1}</Text>
                        <Text numberOfLines={1} style={styles.orderMiniLabel}>
                          {ROW_LABELS[rowId]}
                        </Text>
                        <Pressable
                          onPress={() => move(-1)}
                          disabled={idx === 0}
                          style={[styles.orderMiniBtn, idx === 0 && { opacity: 0.3 }]}
                        >
                          <Ionicons name="arrow-up" size={13} color={COLORS.textPrimary} />
                        </Pressable>
                        <Pressable
                          onPress={() => move(1)}
                          disabled={idx === arr.length - 1}
                          style={[styles.orderMiniBtn, idx === arr.length - 1 && { opacity: 0.3 }]}
                        >
                          <Ionicons name="arrow-down" size={13} color={COLORS.textPrimary} />
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              </>
            )}
          </ScrollView>

          {/* Sticky Bottom Footer */}
          <View style={styles.footer}>
            <GlassPressable
              onPress={() => {
                onClose();
                onOpenSettings();
              }}
              style={styles.secondaryFooterBtn}
            >
              <Ionicons name="options-outline" size={15} color={COLORS.textPrimary} />
              <Text maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} style={styles.secondaryFooterText}>
                FULL SETTINGS
              </Text>
            </GlassPressable>

            <GlassPressable onPress={handleClose} style={styles.doneFooterBtn}>
              <Text maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} style={styles.doneFooterText}>
                DONE
              </Text>
            </GlassPressable>
          </View>
        </Animated.View>
      </KeyboardAvoidingView>

      <ColorPickerModal
        visible={colorPickerTarget !== null}
        mode={colorPickerTarget ?? 'accent'}
        title={
          colorPickerTarget === 'ink'
            ? 'All Text Color'
            : colorPickerTarget === 'background'
              ? 'Box Background Color'
              : 'Side Bar & Border Color'
        }
        initialColor={
          colorPickerTarget === 'ink'
            ? config.textColor
            : colorPickerTarget === 'background'
              ? activeBgHex
              : config.accentColor
        }
        defaultColor={
          colorPickerTarget === 'ink'
            ? '#F5F5F7'
            : colorPickerTarget === 'background'
              ? '#000000'
              : '#F5A524'
        }
        recentColors={config.recentColors}
        onApply={handleApplyColor}
        onClose={() => setColorPickerTarget(null)}
      />
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(3, 5, 10, 0.72)',
  },
  sheet: {
    maxHeight: '84%',
    backgroundColor: '#0A0A0D',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderTopColor: 'rgba(255,255,255,0.22)',
    overflow: 'hidden',
  },
  specularRim: {
    position: 'absolute',
    top: 0,
    left: 44,
    right: 44,
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.28)',
  },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
    marginTop: 8,
    marginBottom: 4,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 12,
    backgroundColor: '#101014',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: COLORS.textPrimary,
  },
  seqChip: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
    backgroundColor: COLORS.accentDim,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
  },
  seqChipText: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.accent,
    fontVariant: ['tabular-nums'],
  },
  subtitle: {
    fontFamily: FONTS.sans,
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  qrBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 34,
    paddingHorizontal: 10,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
    backgroundColor: COLORS.accentDim,
  },
  qrBtnText: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.accent,
    letterSpacing: 0.6,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: COLORS.hairlineStrong,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flexGrow: 0,
  },
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 18,
    gap: 9,
  },
  gpsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1,
    borderColor: COLORS.hairline,
  },
  gpsInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  gpsDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  gpsBarText: {
    flex: 1,
    fontFamily: FONTS.mono,
    fontSize: 10.5,
    color: COLORS.textPrimary,
  },
  miniActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.accentDim,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
  },
  clearOverrideBtn: {
    backgroundColor: 'rgba(34, 197, 94, 0.14)',
    borderColor: 'rgba(34, 197, 94, 0.35)',
  },
  miniActionText: {
    fontFamily: FONTS.mono,
    fontSize: 9.5,
    fontWeight: '700',
    color: COLORS.accent,
    letterSpacing: 0.5,
  },
  fieldCard: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: '#151519',
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  fieldCardActive: {
    borderColor: 'rgba(229,159,42,0.34)',
    backgroundColor: '#151519',
  },
  fieldHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  fieldTitleGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  fieldIconBox: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: COLORS.hairline,
  },
  fieldIconBoxActive: {
    backgroundColor: COLORS.accentDim,
    borderColor: COLORS.accentBorder,
  },
  fieldTitle: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  fieldSubtitle: {
    fontFamily: FONTS.mono,
    fontSize: 9.5,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  fieldHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  useGpsPill: {
    paddingHorizontal: 7,
    paddingVertical: 3.5,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(34, 197, 94, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.36)',
  },
  useGpsText: {
    fontFamily: FONTS.mono,
    fontSize: 8.5,
    fontWeight: '700',
    color: COLORS.ok,
    letterSpacing: 0.4,
  },
  fieldBody: {
    marginTop: 9,
    gap: 8,
  },
  input: {
    height: 40,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: '#0E0E12',
    paddingHorizontal: 12,
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  rowInputs: {
    flexDirection: 'row',
    gap: 8,
  },
  sectionMiniLabel: {
    fontFamily: FONTS.mono,
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.textSecondary,
    marginBottom: 6,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 6,
    paddingRight: 4,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6.5,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: '#0E0E12',
  },
  chipActive: {
    backgroundColor: COLORS.accentDim,
    borderColor: COLORS.accent,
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
  seqRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 40,
    paddingHorizontal: 6,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    backgroundColor: '#0A0D13',
  },
  stepBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValue: {
    fontFamily: FONTS.mono,
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.accent,
    minWidth: 40,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
    backgroundColor: '#101014',
  },
  secondaryFooterBtn: {
    flex: 1,
    height: 40,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: '#151519',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryFooterText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: COLORS.textPrimary,
  },
  doneFooterBtn: {
    flex: 0.85,
    height: 40,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneFooterText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.black,
  },
  logoActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  logoMiniThumb: {
    width: 38,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: 'transparent',
  },
  logoUploadBtn: {
    flex: 1,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
    backgroundColor: COLORS.accentDim,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  logoUploadText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.7,
    color: COLORS.accent,
  },
  tabBar: {
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#101014',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  tabPill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 9,
    alignItems: 'center',
    backgroundColor: '#151519',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  tabPillActive: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  tabPillText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: COLORS.textSecondary,
  },
  tabPillTextActive: {
    color: COLORS.black,
  },
  modeCardBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#151519',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  modeCardBtnActive: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  modeCardText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: COLORS.textPrimary,
  },
  segRow: {
    flexDirection: 'row',
    gap: 4,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    backgroundColor: '#0E0E12',
    alignItems: 'center',
  },
  segBtnActive: {
    borderColor: COLORS.accent,
    backgroundColor: COLORS.accentDim,
  },
  segText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 9.2,
    fontWeight: '700',
    letterSpacing: 0.4,
    color: COLORS.textSecondary,
  },
  segTextActive: {
    color: COLORS.accent,
  },
  colorRowHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  hexBadge: {
    fontFamily: FONTS.mono,
    fontSize: 9,
    fontWeight: '700',
    color: COLORS.textSecondary,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    backgroundColor: '#0E0E12',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  autoPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
    backgroundColor: COLORS.accentDim,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
  },
  autoPillText: {
    fontFamily: FONTS.mono,
    fontSize: 8.5,
    fontWeight: '700',
    color: COLORS.accent,
  },
  swatchWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
  quickSwatch: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  quickSwatchActive: {
    borderWidth: 2.5,
    borderColor: COLORS.accent,
  },
  anySwatchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 26,
    paddingHorizontal: 8,
    borderRadius: 13,
    backgroundColor: '#0E0E12',
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
  },
  anySwatchText: {
    fontFamily: FONTS.mono,
    fontSize: 9,
    fontWeight: '700',
    color: COLORS.accent,
  },
  anyColorWide: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 9,
    backgroundColor: '#0E0E12',
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
  },
  anyColorWideText: {
    flex: 1,
    fontFamily: FONTS.mono,
    fontSize: 9.5,
    fontWeight: '700',
    color: COLORS.accent,
  },
  rainbowDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  colorMiniChip: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  posGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: 174,
    gap: 6,
  },
  posCell: {
    width: 52,
    height: 32,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: '#0E0E12',
    alignItems: 'center',
    justifyContent: 'center',
  },
  posCellEmpty: {
    width: 52,
    height: 32,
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
  miniToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 5,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  miniToggleLabel: {
    flex: 1,
    fontFamily: FONTS.sansMedium,
    fontSize: 12.5,
    color: COLORS.textPrimary,
    paddingRight: 8,
  },
  timePreviewPill: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 9,
    backgroundColor: '#0E0E12',
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
    alignItems: 'center',
    marginBottom: 8,
  },
  timePreviewText: {
    fontFamily: FONTS.mono,
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.accent,
    fontVariant: ['tabular-nums'],
  },
  orderMiniRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  orderMiniIdx: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.accent,
    width: 18,
  },
  orderMiniLabel: {
    flex: 1,
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    color: COLORS.textPrimary,
  },
  orderMiniBtn: {
    width: 28,
    height: 26,
    borderRadius: 6,
    backgroundColor: '#0E0E12',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoDeleteBtn: {
    width: 38,
    height: 38,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.35)',
    backgroundColor: 'rgba(239,68,68,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
