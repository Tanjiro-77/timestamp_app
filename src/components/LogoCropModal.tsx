import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  PanResponder,
  StyleSheet,
  Text,
  View,
  Pressable,
  type LayoutChangeEvent,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { COLORS, FONTS, MAX_CHROME_FONT_SCALE, RADII } from '../theme/tokens';

interface CropRequest {
  uri: string;
  width: number;
  height: number;
  isPng: boolean;
  resolve: (resultUri: string | null) => void;
}

let cropHostPresent: ((req: CropRequest) => void) | null = null;

/**
 * Opens the built-in high-contrast logo cropper (dark mask + vivid amber & dark-outlined handles
 * so crop guides never disappear on white-background images).
 */
export function openLogoCropper(
  uri: string,
  width: number,
  height: number
): Promise<string | null> {
  if (!cropHostPresent) {
    return Promise.resolve(uri);
  }
  const cleanPath = uri.split('?')[0].toLowerCase();
  const isPng = cleanPath.endsWith('.png') || cleanPath.endsWith('.webp');
  return new Promise((resolve) => {
    cropHostPresent!({ uri, width, height, isPng, resolve });
  });
}

interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

type DragMode =
  | 'move'
  | 'tl'
  | 'tr'
  | 'bl'
  | 'br'
  | 't'
  | 'b'
  | 'l'
  | 'r';

const MIN_CROP_PX = 44;

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export const LogoCropHost: React.FC = () => {
  const insets = useSafeInsets();
  const [req, setReq] = useState<CropRequest | null>(null);
  const [stageSize, setStageSize] = useState({ width: 320, height: 420 });
  const [crop, setCrop] = useState<CropRect>({ x: 20, y: 20, w: 200, h: 200 });
  const [applying, setApplying] = useState(false);

  const cropRef = useRef<CropRect>(crop);
  cropRef.current = crop;
  const imgBoxRef = useRef<CropRect>({ x: 0, y: 0, w: 200, h: 200 });
  const dragStartRef = useRef<{ mode: DragMode; rect: CropRect } | null>(null);
  const rafRef = useRef<number | null>(null);
  const pendingCropRef = useRef<CropRect | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  useEffect(() => {
    cropHostPresent = (next) => {
      setApplying(false);
      setReq(next);
    };
    return () => {
      cropHostPresent = null;
    };
  }, []);

  // Compute fitted image rectangle inside the dark stage
  const imgBox = useMemo<CropRect>(() => {
    if (!req || req.width <= 0 || req.height <= 0) {
      return { x: 0, y: 0, w: stageSize.width, h: stageSize.height };
    }
    const pad = 20;
    const availW = Math.max(60, stageSize.width - pad * 2);
    const availH = Math.max(60, stageSize.height - pad * 2);
    const ratio = req.width / req.height;
    let w = availW;
    let h = w / ratio;
    if (h > availH) {
      h = availH;
      w = h * ratio;
    }
    const x = (stageSize.width - w) / 2;
    const y = (stageSize.height - h) / 2;
    return { x, y, w, h };
  }, [req, stageSize.height, stageSize.width]);

  imgBoxRef.current = imgBox;

  // Initialize crop box to cover the fitted image nicely when image/stage opens
  useEffect(() => {
    if (!req) return;
    setCrop({
      x: imgBox.x,
      y: imgBox.y,
      w: imgBox.w,
      h: imgBox.h,
    });
  }, [imgBox.h, imgBox.w, imgBox.x, imgBox.y, req]);

  const applyPreset = useCallback((kind: 'full' | 'square' | 'wide') => {
    const b = imgBoxRef.current;
    if (kind === 'full') {
      setCrop({ x: b.x, y: b.y, w: b.w, h: b.h });
      return;
    }
    if (kind === 'square') {
      const side = Math.min(b.w, b.h) * 0.88;
      setCrop({
        x: b.x + (b.w - side) / 2,
        y: b.y + (b.h - side) / 2,
        w: side,
        h: side,
      });
      return;
    }
    const w = b.w * 0.92;
    const h = Math.min(b.h * 0.92, w * 0.42);
    setCrop({
      x: b.x + (b.w - w) / 2,
      y: b.y + (b.h - h) / 2,
      w,
      h,
    });
  }, []);

  const makeResponder = useCallback((mode: DragMode) => {
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        dragStartRef.current = { mode, rect: { ...cropRef.current } };
      },
      onPanResponderMove: (_, gs) => {
        const start = dragStartRef.current;
        if (!start) return;
        const b = imgBoxRef.current;
        const r = start.rect;
        const minS = Math.min(MIN_CROP_PX, b.w, b.h);
        const rightEdge = r.x + r.w;
        const bottomEdge = r.y + r.h;
        const maxRight = b.x + b.w;
        const maxBottom = b.y + b.h;

        let nx = r.x;
        let ny = r.y;
        let nw = r.w;
        let nh = r.h;

        if (mode === 'move') {
          nx = clamp(r.x + gs.dx, b.x, maxRight - r.w);
          ny = clamp(r.y + gs.dy, b.y, maxBottom - r.h);
        } else {
          if (mode === 'tl' || mode === 'l' || mode === 'bl') {
            nx = clamp(r.x + gs.dx, b.x, rightEdge - minS);
            nw = rightEdge - nx;
          }
          if (mode === 'tr' || mode === 'r' || mode === 'br') {
            const nr = clamp(rightEdge + gs.dx, r.x + minS, maxRight);
            nw = nr - r.x;
          }
          if (mode === 'tl' || mode === 't' || mode === 'tr') {
            ny = clamp(r.y + gs.dy, b.y, bottomEdge - minS);
            nh = bottomEdge - ny;
          }
          if (mode === 'bl' || mode === 'b' || mode === 'br') {
            const nb = clamp(bottomEdge + gs.dy, r.y + minS, maxBottom);
            nh = nb - r.y;
          }
        }

        cropRef.current = { x: nx, y: ny, w: nw, h: nh };
        pendingCropRef.current = cropRef.current;
        if (rafRef.current === null) {
          rafRef.current = requestAnimationFrame(() => {
            rafRef.current = null;
            if (pendingCropRef.current) {
              setCrop(pendingCropRef.current);
              pendingCropRef.current = null;
            }
          });
        }
      },
      onPanResponderRelease: () => {
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        if (pendingCropRef.current) {
          setCrop(pendingCropRef.current);
          pendingCropRef.current = null;
        }
        dragStartRef.current = null;
      },
      onPanResponderTerminate: () => {
        dragStartRef.current = null;
      },
    });
  }, []);

  const moveResp = useMemo(() => makeResponder('move'), [makeResponder]);
  const tlResp = useMemo(() => makeResponder('tl'), [makeResponder]);
  const trResp = useMemo(() => makeResponder('tr'), [makeResponder]);
  const blResp = useMemo(() => makeResponder('bl'), [makeResponder]);
  const brResp = useMemo(() => makeResponder('br'), [makeResponder]);
  const tResp = useMemo(() => makeResponder('t'), [makeResponder]);
  const bResp = useMemo(() => makeResponder('b'), [makeResponder]);
  const lResp = useMemo(() => makeResponder('l'), [makeResponder]);
  const rResp = useMemo(() => makeResponder('r'), [makeResponder]);

  const handleCancel = () => {
    const resolve = req?.resolve;
    setReq(null);
    resolve?.(null);
  };

  const handleUseOriginal = () => {
    const current = req;
    setReq(null);
    current?.resolve(current.uri);
  };

  const handleApplyCrop = async () => {
    if (!req || applying) return;
    setApplying(true);
    try {
      const b = imgBoxRef.current;
      const c = cropRef.current;
      const scaleX = req.width / Math.max(1, b.w);
      const scaleY = req.height / Math.max(1, b.h);

      const originX = Math.max(0, Math.round((c.x - b.x) * scaleX));
      const originY = Math.max(0, Math.round((c.y - b.y) * scaleY));
      const width = Math.max(1, Math.min(req.width - originX, Math.round(c.w * scaleX)));
      const height = Math.max(1, Math.min(req.height - originY, Math.round(c.h * scaleY)));

      const context = ImageManipulator.manipulate(req.uri);
      context.crop({ originX, originY, width, height });
      const imageRef = await context.renderAsync();
      const saved = await imageRef.saveAsync({
        format: req.isPng ? SaveFormat.PNG : SaveFormat.JPEG,
        compress: 0.95,
      });
      const resolve = req.resolve;
      setReq(null);
      setApplying(false);
      resolve(saved.uri);
    } catch {
      const current = req;
      setReq(null);
      setApplying(false);
      current.resolve(current.uri);
    }
  };

  const onStageLayout = (e: LayoutChangeEvent) => {
    setStageSize({
      width: e.nativeEvent.layout.width,
      height: e.nativeEvent.layout.height,
    });
  };

  if (!req) return null;

  const cropRight = crop.x + crop.w;
  const cropBottom = crop.y + crop.h;

  return (
    <Modal
      visible
      animationType="slide"
      transparent={false}
      statusBarTranslucent
      onRequestClose={handleCancel}
    >
      <View
        style={[
          styles.screen,
          {
            paddingTop: Math.max(insets.top, 10),
            paddingLeft: insets.left,
            paddingRight: insets.right,
          },
        ]}
      >
        {/* Header */}
        <View style={styles.header}>
          <Pressable onPress={handleCancel} style={styles.iconBtn} hitSlop={8}>
            <Ionicons name="close" size={20} color={COLORS.textPrimary} />
          </Pressable>
          <View style={styles.headerCenter}>
            <Text maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} style={styles.title}>
              CROP LOGO
            </Text>
            <Text style={styles.subtitle}>
              High-contrast guides visible on white &amp; dark images
            </Text>
          </View>
          <Pressable onPress={handleUseOriginal} style={styles.skipBtn} hitSlop={8}>
            <Text style={styles.skipText}>FULL</Text>
          </Pressable>
        </View>

        {/* High-Contrast Crop Stage */}
        <View style={styles.stage} onLayout={onStageLayout}>
          {/* Fitted Image */}
          <Image
            source={{ uri: req.uri }}
            style={{
              position: 'absolute',
              left: imgBox.x,
              top: imgBox.y,
              width: imgBox.w,
              height: imgBox.h,
            }}
            resizeMode="contain"
            fadeDuration={0}
          />

          {/* Dimmed Outside Mask (4 sides around the crop rectangle) */}
          <View
            pointerEvents="none"
            style={[
              styles.mask,
              { left: 0, right: 0, top: 0, height: Math.max(0, crop.y) },
            ]}
          />
          <View
            pointerEvents="none"
            style={[
              styles.mask,
              {
                left: 0,
                right: 0,
                top: cropBottom,
                bottom: 0,
              },
            ]}
          />
          <View
            pointerEvents="none"
            style={[
              styles.mask,
              {
                left: 0,
                width: Math.max(0, crop.x),
                top: crop.y,
                height: crop.h,
              },
            ]}
          />
          <View
            pointerEvents="none"
            style={[
              styles.mask,
              {
                left: cropRight,
                right: 0,
                top: crop.y,
                height: crop.h,
              },
            ]}
          />

          {/* Crop Box Body (Drag inside to move) */}
          <View
            {...moveResp.panHandlers}
            style={[
              styles.cropFrameOuter,
              {
                left: crop.x,
                top: crop.y,
                width: crop.w,
                height: crop.h,
              },
            ]}
          >
            {/* High-Contrast Double Border (Dark Outer + Vivid Amber Inner) */}
            <View pointerEvents="none" style={styles.cropFrameInner} />

            {/* Dual-Stroke Rule-of-Thirds Grid (clearly visible on pure white!) */}
            <View pointerEvents="none" style={[styles.gridVDark, { left: '33.33%' }]} />
            <View pointerEvents="none" style={[styles.gridVAmber, { left: '33.33%' }]} />
            <View pointerEvents="none" style={[styles.gridVDark, { left: '66.66%' }]} />
            <View pointerEvents="none" style={[styles.gridVAmber, { left: '66.66%' }]} />
            <View pointerEvents="none" style={[styles.gridHDark, { top: '33.33%' }]} />
            <View pointerEvents="none" style={[styles.gridHAmber, { top: '33.33%' }]} />
            <View pointerEvents="none" style={[styles.gridHDark, { top: '66.66%' }]} />
            <View pointerEvents="none" style={[styles.gridHAmber, { top: '66.66%' }]} />
          </View>

          {/* 4 Corner Handles (thick Amber brackets with dark outline) */}
          <View
            {...tlResp.panHandlers}
            style={[styles.cornerTouch, { left: crop.x - 18, top: crop.y - 18 }]}
          >
            <View style={[styles.cornerBracket, styles.cornerTL]} />
          </View>
          <View
            {...trResp.panHandlers}
            style={[styles.cornerTouch, { left: cropRight - 22, top: crop.y - 18 }]}
          >
            <View style={[styles.cornerBracket, styles.cornerTR]} />
          </View>
          <View
            {...blResp.panHandlers}
            style={[styles.cornerTouch, { left: crop.x - 18, top: cropBottom - 22 }]}
          >
            <View style={[styles.cornerBracket, styles.cornerBL]} />
          </View>
          <View
            {...brResp.panHandlers}
            style={[styles.cornerTouch, { left: cropRight - 22, top: cropBottom - 22 }]}
          >
            <View style={[styles.cornerBracket, styles.cornerBR]} />
          </View>

          {/* 4 Edge Pill Handles (high-contrast amber bar + dark border) */}
          <View
            {...tResp.panHandlers}
            style={[
              styles.edgeTouchH,
              { left: crop.x + crop.w / 2 - 24, top: crop.y - 16 },
            ]}
          >
            <View style={styles.edgeBarH} />
          </View>
          <View
            {...bResp.panHandlers}
            style={[
              styles.edgeTouchH,
              { left: crop.x + crop.w / 2 - 24, top: cropBottom - 16 },
            ]}
          >
            <View style={styles.edgeBarH} />
          </View>
          <View
            {...lResp.panHandlers}
            style={[
              styles.edgeTouchV,
              { left: crop.x - 16, top: crop.y + crop.h / 2 - 24 },
            ]}
          >
            <View style={styles.edgeBarV} />
          </View>
          <View
            {...rResp.panHandlers}
            style={[
              styles.edgeTouchV,
              { left: cropRight - 16, top: crop.y + crop.h / 2 - 24 },
            ]}
          >
            <View style={styles.edgeBarV} />
          </View>
        </View>

        {/* Bottom Preset Strip + Apply */}
        <View
          style={[
            styles.footer,
            { paddingBottom: Math.max(insets.bottom, 12) + 6 },
          ]}
        >
          <View style={styles.presetRow}>
            <Pressable onPress={() => applyPreset('full')} style={styles.presetBtn}>
              <Text style={styles.presetText}>RESET</Text>
            </Pressable>
            <Pressable onPress={() => applyPreset('square')} style={styles.presetBtn}>
              <Text style={styles.presetText}>1:1</Text>
            </Pressable>
            <Pressable onPress={() => applyPreset('wide')} style={styles.presetBtn}>
              <Text style={styles.presetText}>WIDE</Text>
            </Pressable>
          </View>

          <Pressable
            onPress={() => void handleApplyCrop()}
            disabled={applying}
            style={styles.applyBtn}
          >
            {applying ? (
              <ActivityIndicator size="small" color={COLORS.black} />
            ) : (
              <>
                <Ionicons name="crop-outline" size={16} color={COLORS.black} />
                <Text style={styles.applyText}>CROP &amp; USE LOGO</Text>
              </>
            )}
          </Pressable>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#0A0A0D',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#101014',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  title: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: COLORS.textPrimary,
  },
  subtitle: {
    fontFamily: FONTS.sans,
    fontSize: 10,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.hairlineStrong,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipBtn: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: '#151519',
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipText: {
    fontFamily: FONTS.mono,
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  stage: {
    flex: 1,
    backgroundColor: '#1A1C22',
    overflow: 'hidden',
    position: 'relative',
  },
  mask: {
    position: 'absolute',
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
  },
  cropFrameOuter: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: '#000000',
  },
  cropFrameInner: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderWidth: 1.5,
    borderColor: COLORS.accent,
  },
  gridVDark: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    marginLeft: -1,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  gridVAmber: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1,
    marginLeft: -0.5,
    backgroundColor: 'rgba(245,165,36,0.72)',
  },
  gridHDark: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 2,
    marginTop: -1,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  gridHAmber: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    marginTop: -0.5,
    backgroundColor: 'rgba(245,165,36,0.72)',
  },
  cornerTouch: {
    position: 'absolute',
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 15,
  },
  cornerBracket: {
    width: 22,
    height: 22,
    borderColor: COLORS.accent,
    shadowColor: '#000000',
    shadowOpacity: 0.95,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
    elevation: 6,
  },
  cornerTL: {
    borderTopWidth: 5,
    borderLeftWidth: 5,
    borderTopLeftRadius: 3,
  },
  cornerTR: {
    borderTopWidth: 5,
    borderRightWidth: 5,
    borderTopRightRadius: 3,
  },
  cornerBL: {
    borderBottomWidth: 5,
    borderLeftWidth: 5,
    borderBottomLeftRadius: 3,
  },
  cornerBR: {
    borderBottomWidth: 5,
    borderRightWidth: 5,
    borderBottomRightRadius: 3,
  },
  edgeTouchH: {
    position: 'absolute',
    width: 48,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 14,
  },
  edgeBarH: {
    width: 30,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.accent,
    borderWidth: 1.5,
    borderColor: '#000000',
    elevation: 5,
  },
  edgeTouchV: {
    position: 'absolute',
    width: 32,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 14,
  },
  edgeBarV: {
    width: 6,
    height: 30,
    borderRadius: 3,
    backgroundColor: COLORS.accent,
    borderWidth: 1.5,
    borderColor: '#000000',
    elevation: 5,
  },
  footer: {
    paddingHorizontal: 14,
    paddingTop: 12,
    gap: 10,
    backgroundColor: '#101014',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
  },
  presetBtn: {
    flex: 1,
    height: 36,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: '#151519',
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetText: {
    fontFamily: FONTS.mono,
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
    letterSpacing: 0.8,
  },
  applyBtn: {
    height: 46,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  applyText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.black,
  },
});
