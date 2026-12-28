import React, { useEffect, useMemo, useRef } from 'react';
import {
  PanResponder,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { COLORS, FONTS } from '../theme/tokens';

interface StudioSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  formatValue?: (val: number) => string;
  onChange: (val: number) => void;
  accentColor?: string;
}

export const StudioSlider: React.FC<StudioSliderProps> = ({
  label,
  value,
  min,
  max,
  step = 0.01,
  formatValue,
  onChange,
  accentColor = COLORS.accent,
}) => {
  const widthRef = useRef(220);
  const rafRef = useRef<number | null>(null);
  const pendingValRef = useRef<number | null>(null);
  const lastEmittedRef = useRef<number>(value);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const clamped = Math.max(min, Math.min(max, value));
  const pct = max > min ? ((clamped - min) / (max - min)) * 100 : 0;

  const flushValue = (val: number, immediate = false) => {
    if (immediate) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      pendingValRef.current = null;
      if (val !== lastEmittedRef.current) {
        lastEmittedRef.current = val;
        onChangeRef.current(val);
      }
      return;
    }

    pendingValRef.current = val;
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const next = pendingValRef.current;
      pendingValRef.current = null;
      if (next !== null && next !== lastEmittedRef.current) {
        lastEmittedRef.current = next;
        onChangeRef.current(next);
      }
    });
  };

  const computeVal = (locX: number) => {
    const w = widthRef.current;
    if (w <= 0) return clamped;
    const ratio = Math.max(0, Math.min(1, locX / w));
    const raw = min + ratio * (max - min);
    const snapped = Math.round(raw / step) * step;
    return Math.max(min, Math.min(max, Number(snapped.toFixed(4))));
  };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponderCapture: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          flushValue(computeVal(e.nativeEvent.locationX), true);
        },
        onPanResponderMove: (e) => {
          flushValue(computeVal(e.nativeEvent.locationX), false);
        },
        onPanResponderRelease: (e) => {
          flushValue(computeVal(e.nativeEvent.locationX), true);
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [min, max, step]
  );

  const handleLayout = (e: LayoutChangeEvent) => {
    widthRef.current = e.nativeEvent.layout.width;
  };

  const display = formatValue ? formatValue(clamped) : `${Math.round(pct)}%`;

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <Text style={styles.label}>{label}</Text>
        <Text style={[styles.value, { color: accentColor }]}>{display}</Text>
      </View>
      <View
        collapsable={false}
        style={styles.touchArea}
        onLayout={handleLayout}
        {...responder.panHandlers}
      >
        <View pointerEvents="none" style={styles.track}>
          <View
            style={[
              styles.fill,
              { width: `${pct}%`, backgroundColor: accentColor },
            ]}
          />
        </View>
        <View
          pointerEvents="none"
          style={[
            styles.thumb,
            {
              left: `${pct}%`,
              borderColor: accentColor,
            },
          ]}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    marginBottom: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  label: {
    fontFamily: FONTS.sansMedium,
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: COLORS.textMuted,
  },
  value: {
    fontFamily: FONTS.mono,
    fontSize: 10.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  touchArea: {
    height: 30,
    justifyContent: 'center',
    position: 'relative',
  },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.12)',
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 3,
  },
  thumb: {
    position: 'absolute',
    width: 19,
    height: 19,
    borderRadius: 9.5,
    backgroundColor: '#FFFFFF',
    borderWidth: 2.5,
    marginLeft: -9.5,
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
});
