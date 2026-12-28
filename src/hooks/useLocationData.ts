import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as Location from 'expo-location';

export type LocationStatus = 'acquiring' | 'locked' | 'denied' | 'error' | 'off';

export interface LocationData {
  latitude: number | null;
  longitude: number | null;
  altitude: number | null;
  speedMs: number | null;
  accuracy: number | null;
  address: string | null;
  status: LocationStatus;
  servicesDisabled: boolean;
  mocked: boolean;
  refreshLocation: () => Promise<string>;
}

function approxDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatGeocodedAddress(item: Location.LocationGeocodedAddress): string | null {
  const parts: string[] = [];
  if (item.name && item.name !== item.street) {
    parts.push(item.name);
  } else if (item.street) {
    parts.push(item.streetNumber ? `${item.streetNumber} ${item.street}` : item.street);
  }
  if (item.district && !parts.includes(item.district)) parts.push(item.district);
  if (item.city && !parts.includes(item.city)) parts.push(item.city);
  if (item.region && item.region !== item.city) parts.push(item.region);
  const cleaned = parts.filter(Boolean).slice(0, 3);
  return cleaned.length > 0 ? cleaned.join(', ') : null;
}

export function useLocationData(enabled: boolean): LocationData {
  const [state, setState] = useState<{
    latitude: number | null;
    longitude: number | null;
    altitude: number | null;
    speedMs: number | null;
    accuracy: number | null;
    address: string | null;
    status: LocationStatus;
    servicesDisabled: boolean;
    mocked: boolean;
  }>({
    latitude: null,
    longitude: null,
    altitude: null,
    speedMs: null,
    accuracy: null,
    address: null,
    status: enabled ? 'acquiring' : 'off',
    servicesDisabled: false,
    mocked: false,
  });

  const lastGeocodeCoords = useRef<{ lat: number; lon: number } | null>(null);
  const geocodeInFlight = useRef(false);

  const maybeReverseGeocode = useCallback(async (lat: number, lon: number, force = false) => {
    if (geocodeInFlight.current) return;
    if (!force && lastGeocodeCoords.current) {
      const moved = approxDistanceMeters(
        lastGeocodeCoords.current.lat,
        lastGeocodeCoords.current.lon,
        lat,
        lon
      );
      if (moved < 20) return;
    }

    geocodeInFlight.current = true;
    try {
      const results = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lon });
      if (results.length > 0) {
        const formatted = formatGeocodedAddress(results[0]);
        if (formatted) {
          lastGeocodeCoords.current = { lat, lon };
          setState((prev) => ({ ...prev, address: formatted }));
        }
      }
    } catch {
      // Geocoding requires network on most devices; coordinates still stay valid
    } finally {
      geocodeInFlight.current = false;
    }
  }, []);

  const applyLocationObject = useCallback(
    (loc: Location.LocationObject, forceGeocode = false) => {
      const { latitude, longitude, altitude, speed, accuracy } = loc.coords;
      const mocked = Boolean(loc.mocked);
      setState((prev) => {
        if (
          prev.status === 'locked' &&
          !prev.servicesDisabled &&
          prev.mocked === mocked &&
          prev.latitude !== null &&
          prev.longitude !== null
        ) {
          const moved = approxDistanceMeters(prev.latitude, prev.longitude, latitude, longitude);
          const accDelta = Math.abs((accuracy ?? 0) - (prev.accuracy ?? 0));
          const altDelta = Math.abs((altitude ?? 0) - (prev.altitude ?? 0));
          if (moved < 2 && accDelta < 2 && altDelta < 1) {
            return prev; // Skip identical update to keep camera UI 60/120fps smooth
          }
        }
        return {
          ...prev,
          latitude,
          longitude,
          altitude: altitude ?? prev.altitude,
          speedMs: speed ?? prev.speedMs,
          accuracy: accuracy ?? prev.accuracy,
          status: 'locked',
          servicesDisabled: false,
          mocked,
        };
      });
      void maybeReverseGeocode(latitude, longitude, forceGeocode);
    },
    [maybeReverseGeocode]
  );

  const refreshLocation = useCallback(async (): Promise<string> => {
    if (!enabled) return 'GPS DISABLED IN SETTINGS';
    try {
      const perm = await Location.getForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        const req = await Location.requestForegroundPermissionsAsync();
        if (req.status !== 'granted') {
          setState((prev) => ({ ...prev, status: 'denied' }));
          return 'LOCATION PERMISSION DENIED';
        }
      }

      const servicesOn = await Location.hasServicesEnabledAsync();
      if (!servicesOn) {
        if (Platform.OS === 'android') {
          try {
            await Location.enableNetworkProviderAsync();
          } catch {
            setState((prev) => ({ ...prev, status: 'error', servicesDisabled: true }));
            return 'TURN ON PHONE GPS';
          }
        } else {
          setState((prev) => ({ ...prev, status: 'error', servicesDisabled: true }));
          return 'TURN ON PHONE GPS';
        }
      }

      setState((prev) =>
        prev.status === 'locked'
          ? { ...prev, servicesDisabled: false }
          : { ...prev, status: 'acquiring', servicesDisabled: false }
      );

      // Try Balanced first for fast indoor lock, then High accuracy
      const fresh = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      applyLocationObject(fresh, true);
      return `GPS ±${Math.round(fresh.coords.accuracy ?? 0)}M`;
    } catch {
      try {
        const fallback = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        applyLocationObject(fallback, true);
        return 'GPS LOCKED (NETWORK)';
      } catch {
        setState((prev) => ({ ...prev, status: prev.latitude !== null ? 'locked' : 'error' }));
        return 'GPS SIGNAL UNAVAILABLE';
      }
    }
  }, [applyLocationObject, enabled]);

  useEffect(() => {
    if (!enabled) {
      setState((prev) => ({ ...prev, status: 'off' }));
      return;
    }

    let mounted = true;
    let subscription: Location.LocationSubscription | null = null;

    const start = async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (!mounted) return;
        if (status !== 'granted') {
          setState((prev) => ({ ...prev, status: 'denied' }));
          return;
        }

        const servicesOn = await Location.hasServicesEnabledAsync();
        if (!mounted) return;
        if (!servicesOn) {
          setState((prev) => ({ ...prev, status: 'error', servicesDisabled: true }));
          return;
        }

        const lastKnown = await Location.getLastKnownPositionAsync({ maxAge: 300000 });
        if (mounted && lastKnown) {
          applyLocationObject(lastKnown, true);
        } else if (mounted) {
          setState((prev) => ({ ...prev, status: 'acquiring', servicesDisabled: false }));
        }

        subscription = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            timeInterval: 2500,
            distanceInterval: 3,
          },
          (loc) => {
            if (!mounted) return;
            applyLocationObject(loc);
          },
          () => {
            if (!mounted) return;
            setState((prev) => ({
              ...prev,
              status: prev.latitude !== null ? 'locked' : 'error',
            }));
          }
        );

        // Also trigger one high-accuracy fix in background for crisp coordinates
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })
          .then((fix) => {
            if (mounted) applyLocationObject(fix, true);
          })
          .catch(() => {
            // Watcher continues supplying network/balanced updates
          });
      } catch {
        if (mounted) {
          setState((prev) => ({ ...prev, status: 'error' }));
        }
      }
    };

    void start();

    return () => {
      mounted = false;
      subscription?.remove();
    };
  }, [applyLocationObject, enabled]);

  return { ...state, refreshLocation };
}
