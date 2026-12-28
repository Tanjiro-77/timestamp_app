import React from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { COLORS, FONTS } from '../theme/tokens';
import type { LogoSize, OverlayCorner } from '../types/watermark';

interface CompassDialProps {
  headingDeg: number | null;
  size: LogoSize;
  position: OverlayCorner;
  visible: boolean;
  scaleMultiplier?: number;
  forExport?: boolean;
  textColor?: string;
  accentColor?: string;
}

const DIAL_SIZE: Record<LogoSize, number> = {
  sm: 58,
  md: 72,
  lg: 88,
};

const CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

function getCornerStyle(corner: OverlayCorner, scaleMultiplier: number): ViewStyle {
  const inset = 12 * scaleMultiplier;
  switch (corner) {
    case 'top-left':
      return { top: inset, left: inset };
    case 'top-right':
      return { top: inset, right: inset };
    case 'bottom-left':
      return { bottom: inset, left: inset };
    case 'bottom-right':
    default:
      return { bottom: inset, right: inset };
  }
}

export const CompassDial: React.FC<CompassDialProps> = React.memo(({
  headingDeg,
  size,
  position,
  visible,
  scaleMultiplier = 1,
  forExport = false,
  textColor,
  accentColor,
}) => {
  if (!visible) return null;
  if (headingDeg === null && forExport) return null;

  const ink = textColor || COLORS.textPrimary;
  const bar = accentColor || COLORS.accent;

  const d = (DIAL_SIZE[size] ?? DIAL_SIZE.sm) * scaleMultiplier;
  const deg = headingDeg !== null ? ((Math.round(headingDeg) % 360) + 360) % 360 : 0;
  const cardinal = headingDeg !== null ? CARDINALS[Math.round(deg / 45) % 8] : '--';
  const labelSize = (size === 'sm' ? 7.5 : size === 'md' ? 8.5 : 10) * scaleMultiplier;

  return (
    <View
      pointerEvents="none"
      style={[
        styles.container,
        getCornerStyle(position, scaleMultiplier),
        {
          width: d,
          height: d,
          borderRadius: d / 2,
          borderWidth: Math.max(1, 1 * scaleMultiplier),
        },
      ]}
    >
      <View
        style={[
          styles.lubberTick,
          {
            top: -1 * scaleMultiplier,
            width: 2 * scaleMultiplier,
            height: 6 * scaleMultiplier,
            borderRadius: 1 * scaleMultiplier,
            backgroundColor: bar,
          },
        ]}
      />

      <View
        style={[
          styles.ring,
          {
            width: d - 4 * scaleMultiplier,
            height: d - 4 * scaleMultiplier,
            borderRadius: (d - 4 * scaleMultiplier) / 2,
            transform: [{ rotate: `${-deg}deg` }],
          },
        ]}
      >
        <Text style={[styles.cardinalN, { top: 2 * scaleMultiplier, fontSize: labelSize, color: ink }]}>
          N
        </Text>
        <Text style={[styles.cardinal, { bottom: 2 * scaleMultiplier, fontSize: labelSize, color: ink, opacity: 0.72 }]}>
          S
        </Text>
        <Text style={[styles.cardinal, { right: 4 * scaleMultiplier, fontSize: labelSize, color: ink, opacity: 0.72 }]}>
          E
        </Text>
        <Text style={[styles.cardinal, { left: 4 * scaleMultiplier, fontSize: labelSize, color: ink, opacity: 0.72 }]}>
          W
        </Text>
      </View>

      <View style={styles.centerReadout}>
        <Text
          style={[
            styles.degText,
            {
              color: ink,
              fontSize: (size === 'sm' ? 10 : size === 'md' ? 12 : 14) * scaleMultiplier,
              lineHeight: (size === 'sm' ? 12 : size === 'md' ? 14 : 16) * scaleMultiplier,
            },
          ]}
        >
          {headingDeg !== null ? `${String(deg).padStart(3, '0')}°` : '---°'}
        </Text>
        <Text
          style={[
            styles.dirText,
            {
              color: ink,
              fontSize: (size === 'sm' ? 7.5 : 8.5) * scaleMultiplier,
              marginTop: 1 * scaleMultiplier,
            },
          ]}
        >
          {cardinal}
        </Text>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    backgroundColor: 'rgba(10, 10, 12, 0.62)',
    borderColor: 'rgba(255, 255, 255, 0.24)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lubberTick: {
    position: 'absolute',
    backgroundColor: COLORS.accent,
    zIndex: 5,
  },
  ring: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardinalN: {
    position: 'absolute',
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.accent,
  },
  cardinal: {
    position: 'absolute',
    fontFamily: FONTS.mono,
    fontWeight: '600',
    color: 'rgba(245, 245, 247, 0.6)',
  },
  centerReadout: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  degText: {
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  dirText: {
    fontFamily: FONTS.sansMedium,
    fontWeight: '700',
    color: COLORS.accent,
    letterSpacing: 0.6,
  },
});
