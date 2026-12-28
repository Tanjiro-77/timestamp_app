import React, { useEffect, useRef } from 'react';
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
  Vibration,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { COLORS, FONTS, MAX_CHROME_FONT_SCALE, RADII } from '../theme/tokens';
import type {
  CornerLogoSource,
  DefectStatusId,
  LogoSize,
  PhotoPhaseId,
  TelemetrySnapshot,
  WatermarkConfig,
} from '../types/watermark';
import { formatCoordinates } from '../utils/formats';
import { pickCustomLogo } from '../utils/logoPicker';
import { GlassPressable } from './GlassPressable';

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
  const backdropOp = useRef(new Animated.Value(0)).current;
  const sheetY = useRef(new Animated.Value(480)).current;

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
              paddingBottom: Math.max(12, insets.bottom + 8),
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
                  QUICK FIELDS
                </Text>
                <View style={styles.seqChip}>
                  <Text style={styles.seqChipText}>{seqStr}</Text>
                </View>
              </View>
              <Text style={styles.subtitle}>
                Edit stamp text &amp; location live — changes apply instantly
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

          {/* Scrollable All-Fields Editor */}
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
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
    backgroundColor: '#FFFFFF',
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
