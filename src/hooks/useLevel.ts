import { useEffect, useRef, useState } from 'react';
import { Accelerometer } from 'expo-sensors';

export interface LevelState {
  /** Roll angle in degrees (-90..+90), 0 means perfectly level horizontally */
  tiltDeg: number;
  /** True when device is within ±1.5° of perfectly level */
  isLevel: boolean;
}

/**
 * Real OS accelerometer horizontal spirit level (Galaxy Ultra / iOS Camera style).
 */
export function useLevel(enabled: boolean): LevelState {
  const [state, setState] = useState<LevelState>({ tiltDeg: 0, isLevel: true });
  const smoothedRef = useRef<number>(0);

  useEffect(() => {
    if (!enabled) return;

    let mounted = true;
    let sub: { remove: () => void } | null = null;

    const start = async () => {
      try {
        const available = await Accelerometer.isAvailableAsync();
        if (!available || !mounted) return;
        Accelerometer.setUpdateInterval(120);
        sub = Accelerometer.addListener(({ x, y }) => {
          if (!mounted) return;
          // Roll relative to vertical portrait holding axis
          const rawDeg = (Math.atan2(x, -y) * 180) / Math.PI;
          const clamped = Math.max(-45, Math.min(45, rawDeg));
          const smoothed = smoothedRef.current * 0.72 + clamped * 0.28;
          smoothedRef.current = smoothed;
          setState({
            tiltDeg: Math.round(smoothed * 10) / 10,
            isLevel: Math.abs(smoothed) < 1.5,
          });
        });
      } catch {
        // Sensor unavailable
      }
    };

    void start();

    return () => {
      mounted = false;
      sub?.remove();
    };
  }, [enabled]);

  return state;
}
