import { useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';
import { Magnetometer } from 'expo-sensors';

function smoothAngle(prev: number | null, next: number, alpha = 0.28): number {
  if (prev === null) return next;
  let diff = next - prev;
  while (diff > 180) diff -= 360;
  while (diff < -180) diff += 360;
  const result = prev + alpha * diff;
  return ((result % 360) + 360) % 360;
}

/**
 * Uses OS-fused heading (Location.watchHeadingAsync: accelerometer + gyro + mag)
 * for accurate orientation while holding the camera upright. Falls back to raw
 * Magnetometer only if heading API is unavailable on the device.
 */
export function useCompass(enabled: boolean): number | null {
  const [heading, setHeading] = useState<number | null>(null);
  const smoothedRef = useRef<number | null>(null);
  const lastEmittedDegRef = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) {
      smoothedRef.current = null;
      setHeading(null);
      return;
    }

    let mounted = true;
    let headingSub: Location.LocationSubscription | null = null;
    let magSub: { remove: () => void } | null = null;

    const pushSample = (rawDeg: number) => {
      if (!mounted || Number.isNaN(rawDeg) || rawDeg < 0) return;
      const smoothed = smoothAngle(smoothedRef.current, rawDeg);
      smoothedRef.current = smoothed;
      const rounded = Math.round(smoothed);
      if (lastEmittedDegRef.current !== null && Math.abs(rounded - lastEmittedDegRef.current) < 2) {
        return;
      }
      lastEmittedDegRef.current = rounded;
      setHeading(smoothed);
    };

    const startFallbackMagnetometer = async () => {
      try {
        const available = await Magnetometer.isAvailableAsync();
        if (!available || !mounted) return;
        Magnetometer.setUpdateInterval(220);
        magSub = Magnetometer.addListener(({ x, y }) => {
          const angleDeg = (Math.atan2(y, x) * 180) / Math.PI;
          const compassDeg = ((angleDeg >= 0 ? angleDeg : angleDeg + 360) - 90 + 360) % 360;
          pushSample(compassDeg);
        });
      } catch {
        // Sensor unavailable on device
      }
    };

    const start = async () => {
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        if (perm.status === 'granted') {
          let lastEmit = 0;
          headingSub = await Location.watchHeadingAsync((obj) => {
            const now = Date.now();
            if (now - lastEmit < 250) return;
            lastEmit = now;
            const deg = obj.trueHeading >= 0 ? obj.trueHeading : obj.magHeading;
            pushSample(deg);
          });
          return;
        }
      } catch {
        // Fall through to magnetometer fallback
      }
      await startFallbackMagnetometer();
    };

    void start();

    return () => {
      mounted = false;
      headingSub?.remove();
      magSub?.remove();
    };
  }, [enabled]);

  return heading;
}
