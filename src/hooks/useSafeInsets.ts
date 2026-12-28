import { Dimensions, Platform, StatusBar, useWindowDimensions } from 'react-native';

export interface SafeInsets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

/**
 * Single source of truth for safe-area insets.
 * Do NOT stack extra +12/+20 padding on top of `insets.bottom` in screens.
 */
export function useSafeInsets(): SafeInsets {
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;

  if (Platform.OS === 'android') {
    const statusH = Math.round(StatusBar.currentHeight ?? 28);
    const screenH = Dimensions.get('screen').height;
    const winH = Dimensions.get('window').height;
    const screenW = Dimensions.get('screen').width;
    const winW = Dimensions.get('window').width;

    // Detect real navigation bar height; fall back cleanly to 52dp (typical 3-button nav)
    // when edge-to-edge reports 0.
    const diffH = Math.max(0, Math.round(screenH - winH - statusH));
    const bottom = isLandscape ? Math.min(Math.max(diffH, 12), 28) : diffH >= 24 ? Math.min(diffH, 58) : 52;
    const top = isLandscape ? Math.min(Math.max(statusH, 8), 24) : Math.max(statusH, 28);
    const side = isLandscape ? Math.min(Math.max(0, Math.round(screenW - winW)), 48) : 0;

    return { top, bottom, left: side, right: side };
  }

  if (Platform.OS === 'ios') {
    const isTall = Math.max(width, height) >= 812;
    return {
      top: isLandscape ? 12 : isTall ? 50 : 22,
      bottom: isLandscape ? 16 : isTall ? 34 : 12,
      left: isLandscape && isTall ? 44 : 0,
      right: isLandscape && isTall ? 44 : 0,
    };
  }

  return { top: 8, bottom: 12, left: 0, right: 0 };
}
