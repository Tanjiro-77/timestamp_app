import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useLevel } from '../hooks/useLevel';
import { COLORS } from '../theme/tokens';

interface SpiritLevelProps {
  enabled: boolean;
}

/**
 * Isolated accelerometer spirit level — re-renders ONLY this tiny overlay,
 * keeping CameraScreen at a rock-solid 0 extra re-renders per second.
 */
export const SpiritLevel: React.FC<SpiritLevelProps> = React.memo(({ enabled }) => {
  const level = useLevel(enabled);

  if (!enabled) return null;

  return (
    <View pointerEvents="none" style={styles.levelWrap}>
      <View
        style={[
          styles.levelGuide,
          level.isLevel && { borderColor: 'rgba(34,197,94,0.68)' },
        ]}
      />
      <View
        style={[
          styles.levelBar,
          {
            backgroundColor: level.isLevel ? COLORS.ok : COLORS.accent,
            transform: [{ rotate: `${-level.tiltDeg}deg` }],
          },
        ]}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  levelWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelGuide: {
    position: 'absolute',
    width: 112,
    height: 1,
    borderTopWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    borderStyle: 'dashed',
  },
  levelBar: {
    width: 64,
    height: 2,
    borderRadius: 1,
    opacity: 0.92,
  },
});
