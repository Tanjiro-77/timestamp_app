import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  type AlertButton,
  type AlertOptions,
  Animated,
  Easing,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  Vibration,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, MAX_CHROME_FONT_SCALE, RADII } from '../theme/tokens';

export type AppAlertTone = 'accent' | 'success' | 'warning' | 'danger';

export interface AppAlertOptions extends AlertOptions {
  tone?: AppAlertTone;
  icon?: keyof typeof Ionicons.glyphMap;
}

interface QueuedAlert {
  id: number;
  title: string;
  message?: string;
  buttons: AlertButton[];
  options?: AppAlertOptions;
}

const APP_ICON = require('../../assets/icon.png');
const USE_NATIVE_DRIVER = Platform.OS !== 'web';

let nextId = 1;
let isAlertVisible = false;
let hostPresent: ((entry: QueuedAlert) => void) | null = null;
const alertQueue: QueuedAlert[] = [];

function triggerPulse(kind: 'light' | 'medium' | 'error' | 'success') {
  if (Platform.OS === 'web') return;
  try {
    if (kind === 'error') Vibration.vibrate([0, 22, 40, 22]);
    else if (kind === 'success') Vibration.vibrate(14);
    else if (kind === 'light') Vibration.vibrate(6);
    else Vibration.vibrate(10);
  } catch {
    // Ignore unsupported vibration hardware
  }
}

function flushQueue() {
  if (isAlertVisible || alertQueue.length === 0 || !hostPresent) return;
  isAlertVisible = true;
  const next = alertQueue.shift()!;
  hostPresent(next);
}

/**
 * GridProof Liquid Glass modal alert system.
 * Drop-in replacement for React Native's Alert.alert() with queued presentation,
 * contextual tone detection, logo halo medallion, and 60/120fps spring physics.
 */
export function showAlert(
  title: string,
  message?: string,
  buttons?: AlertButton[],
  options?: AppAlertOptions
): number {
  const normalizedButtons: AlertButton[] =
    Array.isArray(buttons) && buttons.length > 0
      ? buttons
      : [{ text: 'Got it', style: 'default' }];

  const entry: QueuedAlert = {
    id: nextId++,
    title: title ?? '',
    message: message ?? '',
    buttons: normalizedButtons,
    options,
  };

  const hasDestructive = normalizedButtons.some((b) => b.style === 'destructive');
  triggerPulse(
    options?.tone === 'danger' || hasDestructive
      ? 'error'
      : options?.tone === 'success'
        ? 'success'
        : 'medium'
  );

  alertQueue.push(entry);
  flushQueue();
  return entry.id;
}

function resolveVisuals(entry: QueuedAlert): {
  tone: AppAlertTone;
  color: string;
  softBg: string;
  border: string;
  tag: string;
  icon: keyof typeof Ionicons.glyphMap | null;
  useLogo: boolean;
} {
  const combined = `${entry.title} ${entry.message ?? ''}`.toLowerCase();
  const hasDestructive = entry.buttons.some((b) => b.style === 'destructive');

  let tone: AppAlertTone | undefined = entry.options?.tone;
  if (!tone) {
    if (
      hasDestructive ||
      /\b(delete|remove|reset|clear|fail|failed|error|cannot|denied|invalid|unable)\b/.test(
        combined
      )
    ) {
      tone = 'danger';
    } else if (
      /\b(complete|success|saved|exported|restored|found|ready|certified)\b/.test(combined)
    ) {
      tone = 'success';
    } else if (
      /\b(permission|already|warning|need|disabled|unavailable|required|acquiring|mismatch)\b/.test(
        combined
      )
    ) {
      tone = 'warning';
    } else {
      tone = 'accent';
    }
  }

  if (tone === 'danger') {
    return {
      tone,
      color: COLORS.error,
      softBg: 'rgba(239, 68, 68, 0.14)',
      border: 'rgba(239, 68, 68, 0.36)',
      tag: hasDestructive ? 'CONFIRM ACTION' : 'ATTENTION',
      icon: entry.options?.icon ?? (hasDestructive ? 'trash-outline' : 'alert-circle-outline'),
      useLogo: false,
    };
  }
  if (tone === 'success') {
    return {
      tone,
      color: COLORS.ok,
      softBg: 'rgba(34, 197, 94, 0.14)',
      border: 'rgba(34, 197, 94, 0.36)',
      tag: 'ALL SET',
      icon: entry.options?.icon ?? 'checkmark-circle-outline',
      useLogo: false,
    };
  }
  if (tone === 'warning') {
    return {
      tone,
      color: COLORS.warn,
      softBg: 'rgba(245, 165, 36, 0.14)',
      border: 'rgba(245, 165, 36, 0.38)',
      tag: 'HEADS UP',
      icon: entry.options?.icon ?? 'shield-outline',
      useLogo: false,
    };
  }

  return {
    tone: 'accent',
    color: COLORS.accent,
    softBg: COLORS.accentDim,
    border: COLORS.accentBorder,
    tag: 'GRIDPROOF',
    icon: entry.options?.icon ?? null,
    useLogo: !entry.options?.icon,
  };
}

export const AlertHost: React.FC = () => {
  const [current, setCurrent] = useState<QueuedAlert | null>(null);

  const backdropOp = useRef(new Animated.Value(0)).current;
  const cardOp = useRef(new Animated.Value(0)).current;
  const cardScale = useRef(new Animated.Value(0.86)).current;
  const cardY = useRef(new Animated.Value(18)).current;
  const haloScale = useRef(new Animated.Value(0.92)).current;
  const closingRef = useRef(false);

  const animateIn = useCallback(() => {
    closingRef.current = false;
    backdropOp.setValue(0);
    cardOp.setValue(0);
    cardScale.setValue(0.86);
    cardY.setValue(18);
    haloScale.setValue(0.9);

    Animated.parallel([
      Animated.timing(backdropOp, {
        toValue: 1,
        duration: 160,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(cardOp, {
        toValue: 1,
        duration: 150,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.spring(cardScale, {
        toValue: 1,
        stiffness: 340,
        damping: 22,
        mass: 0.78,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.spring(cardY, {
        toValue: 0,
        stiffness: 320,
        damping: 24,
        mass: 0.8,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.spring(haloScale, {
        toValue: 1,
        stiffness: 260,
        damping: 16,
        mass: 0.8,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start();
  }, [backdropOp, cardOp, cardScale, cardY, haloScale]);

  const dismiss = useCallback(
    (onAfter?: () => void) => {
      if (closingRef.current) return;
      closingRef.current = true;
      triggerPulse('light');

      Animated.parallel([
        Animated.timing(backdropOp, {
          toValue: 0,
          duration: 120,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(cardOp, {
          toValue: 0,
          duration: 115,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(cardScale, {
          toValue: 0.92,
          duration: 115,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(cardY, {
          toValue: 10,
          duration: 115,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]).start(() => {
        closingRef.current = false;
        setCurrent(null);
        isAlertVisible = false;
        try {
          onAfter?.();
        } finally {
          flushQueue();
        }
      });
    },
    [backdropOp, cardOp, cardScale, cardY]
  );

  useEffect(() => {
    hostPresent = (entry) => {
      setCurrent(entry);
      animateIn();
    };
    flushQueue();
    return () => {
      hostPresent = null;
      isAlertVisible = false;
    };
  }, [animateIn]);

  if (!current) return null;

  const visuals = resolveVisuals(current);
  const buttons = current.buttons;
  const isRowLayout = buttons.length === 2;
  const isMenuLayout = buttons.length > 3;

  // Always put Cancel on the left when two buttons sit side by side
  const orderedButtons =
    isRowLayout && buttons[1]?.style === 'cancel' && buttons[0]?.style !== 'cancel'
      ? [buttons[1], buttons[0]]
      : buttons;

  const handleBackdropPress = () => {
    if (current.options?.cancelable === false) return;
    const cancelBtn = buttons.find((b) => b.style === 'cancel');
    dismiss(() => {
      cancelBtn?.onPress?.();
      current.options?.onDismiss?.();
    });
  };

  const renderButton = (btn: AlertButton, idx: number) => {
    const isCancel = btn.style === 'cancel';
    const isDestructive = btn.style === 'destructive';
    const label = btn.text || (isCancel ? 'Cancel' : 'OK');

    if (isCancel) {
      return (
        <Pressable
          key={`${idx}-${label}`}
          onPress={() => dismiss(() => btn.onPress?.())}
          style={({ pressed }) => [
            styles.btnPill,
            styles.btnCancel,
            isRowLayout && styles.btnFlex,
            isMenuLayout && styles.menuCancelGap,
            {
              opacity: pressed ? 0.72 : 1,
              transform: [{ scale: pressed ? 0.96 : 1 }],
            },
          ]}
        >
          <Text
            maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}
            style={styles.btnCancelText}
            numberOfLines={1}
          >
            {label}
          </Text>
        </Pressable>
      );
    }

    if (isMenuLayout) {
      return (
        <Pressable
          key={`${idx}-${label}`}
          onPress={() => dismiss(() => btn.onPress?.())}
          style={({ pressed }) => [
            styles.btnPill,
            isRowLayout && styles.btnFlex,
            {
              backgroundColor: isDestructive ? 'rgba(239, 68, 68, 0.14)' : visuals.softBg,
              borderColor: isDestructive ? 'rgba(239, 68, 68, 0.36)' : visuals.border,
              opacity: pressed ? 0.75 : 1,
              transform: [{ scale: pressed ? 0.97 : 1 }],
            },
          ]}
        >
          <Text
            maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}
            style={[
              styles.btnPrimaryText,
              { color: isDestructive ? COLORS.error : COLORS.textPrimary },
            ]}
            numberOfLines={1}
          >
            {label}
          </Text>
        </Pressable>
      );
    }

    const fill = isDestructive
      ? '#DC2626'
      : visuals.tone === 'success'
        ? '#16A34A'
        : COLORS.accent;
    const textInk =
      isDestructive || visuals.tone === 'success' ? COLORS.white : COLORS.bg;

    return (
      <Pressable
        key={`${idx}-${label}`}
        onPress={() => dismiss(() => btn.onPress?.())}
        style={({ pressed }) => [
          styles.btnPill,
          styles.btnPrimary,
          isRowLayout && styles.btnFlex,
          {
            backgroundColor: fill,
            borderColor: 'rgba(255, 255, 255, 0.28)',
            borderTopColor: 'rgba(255, 255, 255, 0.55)',
            shadowColor: fill,
            opacity: pressed ? 0.88 : 1,
            transform: [{ scale: pressed ? 0.96 : 1 }],
          },
        ]}
      >
        <Text
          maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}
          style={[styles.btnPrimaryText, { color: textInk }]}
          numberOfLines={1}
        >
          {label}
        </Text>
      </Pressable>
    );
  };

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={handleBackdropPress}
    >
      <View style={styles.overlay}>
        <Animated.View style={[styles.backdrop, { opacity: backdropOp }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={handleBackdropPress} />
        </Animated.View>

        <Animated.View
          accessibilityRole="alert"
          style={[
            styles.card,
            {
              borderColor: visuals.border,
              borderTopColor: 'rgba(255, 255, 255, 0.42)',
              opacity: cardOp,
              transform: [{ scale: cardScale }, { translateY: cardY }],
            },
          ]}
        >
          {/* Ambient top accent glow bar */}
          <View
            pointerEvents="none"
            style={[styles.topStrip, { backgroundColor: visuals.color }]}
          />
          <View
            pointerEvents="none"
            style={[styles.topGlowVeil, { backgroundColor: visuals.softBg }]}
          />
          <View pointerEvents="none" style={styles.innerRim} />

          {/* Dual-ring liquid glass halo medallion */}
          <Animated.View
            style={[
              styles.medallionHalo,
              {
                backgroundColor: visuals.softBg,
                borderColor: visuals.border,
                transform: [{ scale: haloScale }],
              },
            ]}
          >
            <View
              style={[
                styles.medallionCore,
                {
                  borderColor: visuals.border,
                  backgroundColor: visuals.useLogo ? '#08090C' : visuals.softBg,
                  shadowColor: visuals.color,
                },
              ]}
            >
              {visuals.useLogo ? (
                <Image source={APP_ICON} style={styles.medallionLogo} resizeMode="cover" />
              ) : (
                <Ionicons
                  name={visuals.icon ?? 'information-circle-outline'}
                  size={26}
                  color={visuals.color}
                />
              )}
            </View>
          </Animated.View>

          {/* Micro tag pill */}
          <View
            style={[
              styles.tagPill,
              {
                backgroundColor: visuals.softBg,
                borderColor: visuals.border,
              },
            ]}
          >
            <Text
              maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}
              style={[styles.tagText, { color: visuals.color }]}
            >
              {visuals.tag}
            </Text>
          </View>

          {/* Title */}
          {!!current.title && (
            <Text maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} style={styles.title}>
              {current.title}
            </Text>
          )}

          {/* Message */}
          {!!current.message && (
            <ScrollView
              style={styles.messageScroll}
              contentContainerStyle={styles.messageContent}
              showsVerticalScrollIndicator={false}
              bounces={false}
            >
              <Text style={styles.message}>{current.message}</Text>
            </ScrollView>
          )}

          {/* Actions */}
          {isMenuLayout ? (
            <ScrollView
              style={styles.menuScroll}
              contentContainerStyle={styles.btnStack}
              showsVerticalScrollIndicator={false}
              bounces={false}
            >
              {orderedButtons.map(renderButton)}
            </ScrollView>
          ) : (
            <View style={[styles.actionsWrap, isRowLayout ? styles.btnRow : styles.btnStack]}>
              {orderedButtons.map(renderButton)}
            </View>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(3, 5, 9, 0.76)',
  },
  card: {
    width: '100%',
    maxWidth: 344,
    borderRadius: 28,
    borderWidth: 1.25,
    backgroundColor: 'rgba(15, 18, 26, 0.96)',
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 20,
    alignItems: 'center',
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#000',
    shadowOpacity: 0.58,
    shadowRadius: 32,
    shadowOffset: { width: 0, height: 18 },
    elevation: 24,
  },
  topStrip: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3.5,
  },
  topGlowVeil: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 112,
    opacity: 0.35,
  },
  innerRim: {
    position: 'absolute',
    top: 3.5,
    left: 36,
    right: 36,
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255, 255, 255, 0.34)',
  },
  medallionHalo: {
    width: 74,
    height: 74,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  medallionCore: {
    width: 56,
    height: 56,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    shadowOpacity: 0.45,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  medallionLogo: {
    width: '100%',
    height: '100%',
  },
  tagPill: {
    paddingHorizontal: 10,
    paddingVertical: 3.5,
    borderRadius: RADII.pill,
    borderWidth: 1,
    marginBottom: 9,
  },
  tagText: {
    fontFamily: FONTS.mono,
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  title: {
    fontFamily: FONTS.sansMedium,
    fontSize: 18.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
    textAlign: 'center',
    letterSpacing: -0.2,
    marginBottom: 6,
  },
  messageScroll: {
    width: '100%',
    maxHeight: 165,
  },
  messageContent: {
    paddingHorizontal: 4,
  },
  message: {
    fontFamily: FONTS.sans,
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  actionsWrap: {
    width: '100%',
    marginTop: 22,
  },
  menuScroll: {
    width: '100%',
    maxHeight: 250,
    marginTop: 18,
  },
  btnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  btnStack: {
    flexDirection: 'column',
    gap: 10,
  },
  btnFlex: {
    flex: 1,
  },
  menuCancelGap: {
    marginTop: 4,
  },
  btnPill: {
    height: 46,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnCancel: {
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderColor: 'rgba(255, 255, 255, 0.14)',
    borderTopColor: 'rgba(255, 255, 255, 0.28)',
  },
  btnCancelText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  btnPrimary: {
    shadowOpacity: 0.36,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 6,
  },
  btnPrimaryText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: 0.25,
  },
});
