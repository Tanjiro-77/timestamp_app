import { Platform, StatusBar, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export interface SafeInsets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/**
 * Single source of truth for real device safe-area insets (notch, Dynamic Island,
 * punch-hole cutouts, gesture bar, 3-button nav, landscape sides).
 * Backed by react-native-safe-area-context's SafeAreaProvider at app root so
 * every screen and Modal receives accurate insets even on large edge-to-edge phones.
 */
export function useSafeInsets(): SafeInsets {
  const real = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;

  if (Platform.OS === 'android') {
    const statusH = Math.round(StatusBar.currentHeight ?? 0);
    const top = Math.max(real.top, isLandscape ? 8 : Math.max(statusH, 24));
    const bottom = Math.max(real.bottom, isLandscape ? 12 : 16);
    const left = Math.max(real.left, 0);
    const right = Math.max(real.right, 0);
    return { top, bottom, left, right };
  }

  if (Platform.OS === 'ios') {
    return {
      top: Math.max(real.top, isLandscape ? 10 : 20),
      bottom: Math.max(real.bottom, isLandscape ? 12 : 10),
      left: real.left,
      right: real.right,
    };
  }

  return {
    top: Math.max(real.top, 8),
    bottom: Math.max(real.bottom, 12),
    left: real.left,
    right: real.right,
  };
}
