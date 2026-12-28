import React, { useRef } from 'react';
import {
  Animated,
  Pressable,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

interface GlassPressableProps extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  pressScale?: number;
  children: React.ReactNode;
}

/**
 * Apple Liquid Glass tactile spring pressable — GPU-only 60/120fps scale + sheen pulse.
 */
export const GlassPressable: React.FC<GlassPressableProps> = ({
  style,
  pressScale = 0.92,
  onPressIn,
  onPressOut,
  children,
  ...rest
}) => {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;

  const handleIn: PressableProps['onPressIn'] = (e) => {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: pressScale,
        stiffness: 620,
        damping: 26,
        mass: 0.6,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0.84,
        duration: 70,
        useNativeDriver: true,
      }),
    ]).start();
    onPressIn?.(e);
  };

  const handleOut: PressableProps['onPressOut'] = (e) => {
    Animated.parallel([
      Animated.spring(scale, {
        toValue: 1,
        stiffness: 420,
        damping: 18,
        mass: 0.68,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 120,
        useNativeDriver: true,
      }),
    ]).start();
    onPressOut?.(e);
  };

  return (
    <Pressable onPressIn={handleIn} onPressOut={handleOut} {...rest}>
      <Animated.View style={[style, { opacity, transform: [{ scale }] }]}>
        {children}
      </Animated.View>
    </Pressable>
  );
};
