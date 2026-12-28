import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { COLORS, FONTS, MAX_CHROME_FONT_SCALE, RADII } from '../theme/tokens';
import {
  clamp,
  getContrastTextColor,
  hexToHsv,
  hsvToHex,
  hsvToRgb,
  normalizeHex,
  rgbToHex,
  rgbToHsv,
  type HSV,
  type RGB,
} from '../utils/color';

export type ColorPickerMode = 'ink' | 'accent' | 'background';

interface ColorPickerModalProps {
  visible: boolean;
  title: string;
  mode: ColorPickerMode;
  initialColor: string;
  defaultColor: string;
  recentColors?: string[];
  onApply: (hex: string) => void;
  onClose: () => void;
}

const HUE_GRADIENT: readonly [string, string, string, string, string, string, string] = [
  '#FF0000',
  '#FFFF00',
  '#00FF00',
  '#00FFFF',
  '#0000FF',
  '#FF00FF',
  '#FF0000',
];

const QUICK_PALETTE: readonly string[] = [
  // Neutrals
  '#FFFFFF', '#F5F5F7', '#E2E8F0', '#94A3B8', '#475569', '#1E293B', '#111113', '#000000',
  // Reds / Oranges / Ambers
  '#FEE2E2', '#F87171', '#EF4444', '#B91C1C', '#FB923C', '#F97316', '#F5A524', '#D97706',
  // Yellows / Limes / Greens
  '#FEF08A', '#FACC15', '#EAB308', '#A3E635', '#84CC16', '#4ADE80', '#22C55E', '#15803D',
  // Cyans / Blues / Purples / Pinks
  '#67E8F9', '#06B6D4', '#38BDF8', '#3B82F6', '#1D4ED8', '#818CF8', '#A855F7', '#EC4899',
];

export const ColorPickerModal: React.FC<ColorPickerModalProps> = ({
  visible,
  title,
  mode,
  initialColor,
  defaultColor,
  recentColors = [],
  onApply,
  onClose,
}) => {
  const insets = useSafeInsets();
  const [hsv, setHsv] = useState<HSV>(() => hexToHsv(initialColor));
  const [hexInput, setHexInput] = useState(() => normalizeHex(initialColor) ?? '#FFFFFF');
  const [hexInvalid, setHexInvalid] = useState(false);

  const svSizeRef = useRef({ width: 280, height: 180 });
  const hueWidthRef = useRef(280);
  const sliderWidthRef = useRef<Record<'r' | 'g' | 'b', number>>({
    r: 220,
    g: 220,
    b: 220,
  });
  const hsvRef = useRef<HSV>(hsv);
  hsvRef.current = hsv;
  const rafRef = useRef<number | null>(null);
  const pendingHsvRef = useRef<HSV | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  useEffect(() => {
    if (!visible) return;
    const norm = normalizeHex(initialColor) ?? defaultColor;
    setHsv(hexToHsv(norm));
    setHexInput(norm);
    setHexInvalid(false);
  }, [defaultColor, initialColor, visible]);

  const currentHex = useMemo(() => hsvToHex(hsv), [hsv]);
  const currentRgb = useMemo(() => hsvToRgb(hsv), [hsv]);
  const currentRgbRef = useRef<RGB>(currentRgb);
  currentRgbRef.current = currentRgb;
  const pureHueHex = useMemo(
    () => hsvToHex({ h: hsv.h, s: 1, v: 1 }),
    [hsv.h]
  );

  const scheduleHsv = useCallback((next: HSV, immediate = false) => {
    const clamped: HSV = {
      h: ((next.h % 360) + 360) % 360,
      s: clamp(next.s, 0, 1),
      v: clamp(next.v, 0, 1),
    };
    hsvRef.current = clamped;
    if (immediate) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      pendingHsvRef.current = null;
      setHsv(clamped);
      setHexInput(hsvToHex(clamped));
      setHexInvalid(false);
      return;
    }
    pendingHsvRef.current = clamped;
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const latest = pendingHsvRef.current;
      pendingHsvRef.current = null;
      if (latest) {
        setHsv(latest);
        setHexInput(hsvToHex(latest));
        setHexInvalid(false);
      }
    });
  }, []);

  const syncFromHsv = useCallback((next: HSV) => {
    const clamped: HSV = {
      h: ((next.h % 360) + 360) % 360,
      s: clamp(next.s, 0, 1),
      v: clamp(next.v, 0, 1),
    };
    setHsv(clamped);
    setHexInput(hsvToHex(clamped));
    setHexInvalid(false);
  }, []);

  const syncFromRgb = useCallback((next: RGB) => {
    const clamped: RGB = {
      r: Math.round(clamp(next.r, 0, 255)),
      g: Math.round(clamp(next.g, 0, 255)),
      b: Math.round(clamp(next.b, 0, 255)),
    };
    setHsv(rgbToHsv(clamped));
    setHexInput(rgbToHex(clamped));
    setHexInvalid(false);
  }, []);

  const syncFromHex = useCallback((raw: string) => {
    setHexInput(raw.toUpperCase());
    const norm = normalizeHex(raw);
    if (norm) {
      setHsv(hexToHsv(norm));
      setHexInvalid(false);
    } else {
      setHexInvalid(raw.trim().length > 0);
    }
  }, []);

  const handleSvTouch = useCallback(
    (locX: number, locY: number, immediate = false) => {
      const { width, height } = svSizeRef.current;
      if (width <= 0 || height <= 0) return;
      const s = clamp(locX / width, 0, 1);
      const v = clamp(1 - locY / height, 0, 1);
      scheduleHsv({ ...hsvRef.current, s, v }, immediate);
    },
    [scheduleHsv]
  );

  const svResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponderCapture: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          handleSvTouch(e.nativeEvent.locationX, e.nativeEvent.locationY, true);
        },
        onPanResponderMove: (e) => {
          handleSvTouch(e.nativeEvent.locationX, e.nativeEvent.locationY, false);
        },
        onPanResponderRelease: (e) => {
          handleSvTouch(e.nativeEvent.locationX, e.nativeEvent.locationY, true);
        },
      }),
    [handleSvTouch]
  );

  const handleHueTouch = useCallback(
    (locX: number, immediate = false) => {
      const w = hueWidthRef.current;
      if (w <= 0) return;
      const h = clamp(locX / w, 0, 1) * 359.9;
      scheduleHsv({ ...hsvRef.current, h }, immediate);
    },
    [scheduleHsv]
  );

  const hueResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponderCapture: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          handleHueTouch(e.nativeEvent.locationX, true);
        },
        onPanResponderMove: (e) => {
          handleHueTouch(e.nativeEvent.locationX, false);
        },
        onPanResponderRelease: (e) => {
          handleHueTouch(e.nativeEvent.locationX, true);
        },
      }),
    [handleHueTouch]
  );

  const makeChannelResponder = useCallback(
    (channel: 'r' | 'g' | 'b') =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponderCapture: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          const w = sliderWidthRef.current[channel] || 1;
          const val = Math.round(clamp(e.nativeEvent.locationX / w, 0, 1) * 255);
          scheduleHsv(rgbToHsv({ ...currentRgbRef.current, [channel]: val }), true);
        },
        onPanResponderMove: (e) => {
          const w = sliderWidthRef.current[channel] || 1;
          const val = Math.round(clamp(e.nativeEvent.locationX / w, 0, 1) * 255);
          scheduleHsv(rgbToHsv({ ...currentRgbRef.current, [channel]: val }), false);
        },
        onPanResponderRelease: (e) => {
          const w = sliderWidthRef.current[channel] || 1;
          const val = Math.round(clamp(e.nativeEvent.locationX / w, 0, 1) * 255);
          scheduleHsv(rgbToHsv({ ...currentRgbRef.current, [channel]: val }), true);
        },
      }),
    [scheduleHsv]
  );

  const rResponder = useMemo(() => makeChannelResponder('r'), [makeChannelResponder]);
  const gResponder = useMemo(() => makeChannelResponder('g'), [makeChannelResponder]);
  const bResponder = useMemo(() => makeChannelResponder('b'), [makeChannelResponder]);

  const onSvLayout = (e: LayoutChangeEvent) => {
    svSizeRef.current = {
      width: e.nativeEvent.layout.width,
      height: e.nativeEvent.layout.height,
    };
  };

  const onHueLayout = (e: LayoutChangeEvent) => {
    hueWidthRef.current = e.nativeEvent.layout.width;
  };

  const contrastInk = getContrastTextColor(currentHex);

  const renderPreview = () => {
    if (mode === 'ink') {
      return (
        <View style={[styles.previewCard, { backgroundColor: '#11141A' }]}>
          <Text style={[styles.previewBadge, { color: currentHex, marginBottom: 2 }]}>
            INSPECTION · #0042 · NET
          </Text>
          <Text style={[styles.previewStampMain, { color: currentHex }]}>
            28 Dec 2026  09:32 PM
          </Text>
          <Text style={[styles.previewStampSub, { color: currentHex, opacity: 0.84 }]}>
            29.0642°N, 77.7058°E · Sector 4
          </Text>
        </View>
      );
    }
    if (mode === 'accent') {
      return (
        <View style={[styles.previewCard, { backgroundColor: '#11141A', borderWidth: 1.5, borderColor: currentHex, borderLeftWidth: 5, borderLeftColor: currentHex }]}>
          <Text style={[styles.previewStampMain, { color: '#F5F5F7' }]}>
            Side Bar &amp; Border Highlight
          </Text>
          <Text style={[styles.previewStampSub, { color: '#CBD5E1', marginTop: 3 }]}>
            Controls the colored edge stripe &amp; border outline
          </Text>
        </View>
      );
    }
    return (
      <View style={[styles.previewCard, { backgroundColor: currentHex, borderColor: 'rgba(255,255,255,0.22)' }]}>
        <Text style={[styles.previewStampMain, { color: contrastInk }]}>
          2026-12-28 14:35:09
        </Text>
        <Text style={[styles.previewStampSub, { color: contrastInk, opacity: 0.82 }]}>
          Recommended text: {contrastInk === '#111113' ? 'DARK' : 'LIGHT'}
        </Text>
      </View>
    );
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={[
          styles.screen,
          {
            paddingTop: Math.max(insets.top, 8),
            paddingLeft: insets.left,
            paddingRight: insets.right,
          },
        ]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} style={styles.title}>
              {title.toUpperCase()}
            </Text>
            <Text style={styles.subtitle}>Pick any of 16.7M colors</Text>
          </View>
          <Pressable
            onPress={() => syncFromHsv(hexToHsv(defaultColor))}
            style={styles.resetBtn}
            hitSlop={8}
          >
            <Text style={styles.resetText}>DEFAULT</Text>
          </Pressable>
          <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={8}>
            <Ionicons name="close" size={19} color={COLORS.textPrimary} />
          </Pressable>
        </View>

        <ScrollView
          style={styles.body}
          contentContainerStyle={[
            styles.bodyContent,
            { paddingBottom: Math.max(insets.bottom, 14) + 18 },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Live Context Preview */}
          {renderPreview()}

          {/* 2D HSV Saturation/Brightness Pad */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionLabel}>SHADE &amp; BRIGHTNESS</Text>
            <Text style={styles.hueDeg}>
              H {Math.round(hsv.h)}° · S {Math.round(hsv.s * 100)}% · B {Math.round(hsv.v * 100)}%
            </Text>
          </View>
          <View
            style={[styles.svPad, { backgroundColor: pureHueHex }]}
            onLayout={onSvLayout}
            {...svResponder.panHandlers}
          >
            <LinearGradient
              colors={['#FFFFFF', 'rgba(255,255,255,0)']}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
            <LinearGradient
              colors={['rgba(0,0,0,0)', '#000000']}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
            <View
              pointerEvents="none"
              style={[
                styles.svThumb,
                {
                  left: `${hsv.s * 100}%`,
                  top: `${(1 - hsv.v) * 100}%`,
                  backgroundColor: currentHex,
                  borderColor: hsv.v > 0.55 && hsv.s < 0.35 ? '#111113' : '#FFFFFF',
                },
              ]}
            />
          </View>

          {/* Rainbow Hue Slider */}
          <Text style={[styles.sectionLabel, { marginTop: 14, marginBottom: 6 }]}>
            HUE SPECTRUM
          </Text>
          <View
            style={styles.hueTrack}
            onLayout={onHueLayout}
            {...hueResponder.panHandlers}
          >
            <LinearGradient
              colors={HUE_GRADIENT}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.hueGradient}
              pointerEvents="none"
            />
            <View
              pointerEvents="none"
              style={[
                styles.hueThumb,
                {
                  left: `${(hsv.h / 360) * 100}%`,
                  backgroundColor: pureHueHex,
                },
              ]}
            />
          </View>

          {/* Hex Code + Swatch Comparison */}
          <View style={styles.hexRow}>
            <View style={styles.compareBox}>
              <View style={[styles.compareHalf, { backgroundColor: normalizeHex(initialColor) ?? defaultColor }]} />
              <View style={[styles.compareHalf, { backgroundColor: currentHex }]} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.microLabel}>HEX CODE</Text>
              <TextInput
                value={hexInput}
                onChangeText={syncFromHex}
                placeholder="#F5A524"
                placeholderTextColor={COLORS.textMuted}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={7}
                style={[
                  styles.hexInput,
                  hexInvalid && { borderColor: COLORS.error },
                ]}
              />
            </View>
          </View>

          {/* RGB Precision Sliders */}
          <View style={styles.rgbCard}>
            {(
              [
                ['r', 'R', currentRgb.r, ['#000000', '#FF0000'], rResponder],
                ['g', 'G', currentRgb.g, ['#000000', '#00FF00'], gResponder],
                ['b', 'B', currentRgb.b, ['#000000', '#0000FF'], bResponder],
              ] as const
            ).map(([ch, label, val, gradColors, responder]) => (
              <View key={ch} style={styles.rgbRow}>
                <Text style={styles.rgbLabel}>{label}</Text>
                <View
                  style={styles.rgbTrack}
                  onLayout={(e) => {
                    sliderWidthRef.current[ch] = e.nativeEvent.layout.width;
                  }}
                  {...responder.panHandlers}
                >
                  <LinearGradient
                    colors={gradColors}
                    start={{ x: 0, y: 0.5 }}
                    end={{ x: 1, y: 0.5 }}
                    style={styles.rgbGradient}
                    pointerEvents="none"
                  />
                  <View
                    pointerEvents="none"
                    style={[
                      styles.rgbThumb,
                      { left: `${(val / 255) * 100}%` },
                    ]}
                  />
                </View>
                <Text style={styles.rgbValue}>{String(val).padStart(3, ' ')}</Text>
              </View>
            ))}
          </View>

          {/* Recent Colors */}
          {recentColors.length > 0 && (
            <>
              <Text style={[styles.sectionLabel, { marginTop: 14, marginBottom: 6 }]}>
                RECENT COLORS
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.recentRow}
              >
                {recentColors.map((hex) => {
                  const active = currentHex === normalizeHex(hex);
                  return (
                    <Pressable
                      key={hex}
                      onPress={() => syncFromHsv(hexToHsv(hex))}
                      style={[
                        styles.paletteCell,
                        { backgroundColor: hex },
                        active && styles.paletteCellActive,
                      ]}
                    />
                  );
                })}
              </ScrollView>
            </>
          )}

          {/* Quick Rich Palette (32 Colors) */}
          <Text style={[styles.sectionLabel, { marginTop: 14, marginBottom: 8 }]}>
            QUICK PALETTE
          </Text>
          <View style={styles.paletteGrid}>
            {QUICK_PALETTE.map((hex) => {
              const active = currentHex === hex;
              return (
                <Pressable
                  key={hex}
                  onPress={() => syncFromHsv(hexToHsv(hex))}
                  style={[
                    styles.paletteSwatch,
                    { backgroundColor: hex },
                    active && styles.paletteCellActive,
                  ]}
                />
              );
            })}
          </View>
        </ScrollView>

        {/* Bottom Sticky Actions */}
        <View
          style={[
            styles.footer,
            { paddingBottom: Math.max(insets.bottom, 12) },
          ]}
        >
          <Pressable onPress={onClose} style={styles.cancelBtn}>
            <Text style={styles.cancelText}>CANCEL</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              onApply(currentHex);
              onClose();
            }}
            style={styles.applyBtn}
          >
            <View
              style={[
                styles.applySwatch,
                { backgroundColor: currentHex },
              ]}
            />
            <Text style={styles.applyText}>APPLY {currentHex}</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#0A0A0D',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#101014',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  title: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: COLORS.textPrimary,
  },
  subtitle: {
    fontFamily: FONTS.mono,
    fontSize: 9.5,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  resetBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: '#151519',
  },
  resetText: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textSecondary,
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
  body: {
    flex: 1,
  },
  bodyContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  previewCard: {
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    marginBottom: 14,
  },
  previewBadge: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  previewStampMain: {
    fontFamily: FONTS.mono,
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  previewStampSub: {
    fontFamily: FONTS.mono,
    fontSize: 10.5,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  sectionLabel: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.1,
    color: COLORS.textSecondary,
  },
  hueDeg: {
    fontFamily: FONTS.mono,
    fontSize: 9.5,
    color: COLORS.textMuted,
    fontVariant: ['tabular-nums'],
  },
  svPad: {
    width: '100%',
    height: 200,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    position: 'relative',
  },
  svThumb: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2.5,
    marginLeft: -12,
    marginTop: -12,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  hueTrack: {
    width: '100%',
    height: 30,
    justifyContent: 'center',
    position: 'relative',
  },
  hueGradient: {
    width: '100%',
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  hueThumb: {
    position: 'absolute',
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    marginLeft: -13,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 5,
  },
  hexRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 12,
    marginTop: 14,
  },
  compareBox: {
    width: 72,
    height: 44,
    borderRadius: 10,
    overflow: 'hidden',
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  compareHalf: {
    flex: 1,
  },
  microLabel: {
    fontFamily: FONTS.sansMedium,
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.textMuted,
    marginBottom: 4,
  },
  hexInput: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: '#151519',
    paddingHorizontal: 14,
    fontFamily: FONTS.mono,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: COLORS.textPrimary,
  },
  rgbCard: {
    marginTop: 14,
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#151519',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    gap: 10,
  },
  rgbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rgbLabel: {
    fontFamily: FONTS.mono,
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
    width: 14,
  },
  rgbTrack: {
    flex: 1,
    height: 26,
    justifyContent: 'center',
    position: 'relative',
  },
  rgbGradient: {
    width: '100%',
    height: 12,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  rgbThumb: {
    position: 'absolute',
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#0A0A0D',
    marginLeft: -10,
    elevation: 3,
  },
  rgbValue: {
    fontFamily: FONTS.mono,
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
    width: 30,
    textAlign: 'right',
    fontVariant: ['tabular-nums'],
  },
  recentRow: {
    gap: 8,
    paddingVertical: 2,
  },
  paletteCell: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  paletteGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  paletteSwatch: {
    width: '10.6%',
    aspectRatio: 1,
    minWidth: 32,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  paletteCellActive: {
    borderWidth: 2.5,
    borderColor: COLORS.accent,
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: '#101014',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  cancelBtn: {
    flex: 0.7,
    height: 46,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: '#151519',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.textSecondary,
  },
  applyBtn: {
    flex: 1.3,
    height: 46,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  applySwatch: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: 'rgba(0,0,0,0.4)',
  },
  applyText: {
    fontFamily: FONTS.mono,
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: COLORS.black,
  },
});
