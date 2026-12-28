import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Sharing from 'expo-sharing';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { COLORS, FONTS, GLASS_PILL, MAX_CHROME_FONT_SCALE, RADII } from '../theme/tokens';
import type { CapturedMediaItem } from '../types/watermark';
import { formatTimestamp } from '../utils/formats';
import { showAlert } from './AppAlert';

interface CapturePreviewModalProps {
  item: CapturedMediaItem | null;
  onClose: () => void;
  onSave: (item: CapturedMediaItem) => Promise<void>;
  onUseGhost?: (uri: string) => void;
  onDelete?: (id: string) => void;
  saving: boolean;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 8;
const ZOOM_PRESETS = [1, 2, 4, 6] as const;

const VideoPreviewPlayer: React.FC<{ uri: string }> = ({ uri }) => {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    p.play();
  });

  return (
    <VideoView
      player={player}
      style={styles.previewImage}
      contentFit="contain"
      nativeControls
    />
  );
};

function clampOffset(offset: number, dim: number, scale: number): number {
  const maxOffset = Math.max(0, ((scale - 1) * dim) / 2);
  return Math.max(-maxOffset, Math.min(maxOffset, offset));
}

export const CapturePreviewModal: React.FC<CapturePreviewModalProps> = ({
  item,
  onClose,
  onSave,
  onUseGhost,
  onDelete,
  saving,
}) => {
  const insets = useSafeInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const [sharing, setSharing] = useState(false);
  const [hudVisible, setHudVisible] = useState(true);
  const [displayZoom, setDisplayZoom] = useState(1);

  const scaleAnim = useRef(new Animated.Value(1)).current;
  const txAnim = useRef(new Animated.Value(0)).current;
  const tyAnim = useRef(new Animated.Value(0)).current;

  const scaleRef = useRef(1);
  const txRef = useRef(0);
  const tyRef = useRef(0);
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartScaleRef = useRef(1);
  const pinchStartMidRef = useRef<{ x: number; y: number } | null>(null);
  const pinchStartTxRef = useRef(0);
  const pinchStartTyRef = useRef(0);
  const panStartRef = useRef<{ x: number; y: number; touchX: number; touchY: number } | null>(null);
  const wasPinchingRef = useRef(false);
  const lastTapRef = useRef(0);
  const lastTapPosRef = useRef<{ x: number; y: number }>({ x: winW / 2, y: winH / 2 });
  const tapMovedRef = useRef(false);
  const hudToggleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastZoomUiUpdateRef = useRef(0);
  const dimsRef = useRef({ width: winW, height: winH });
  dimsRef.current = { width: winW, height: winH };

  useEffect(() => {
    return () => {
      if (hudToggleTimerRef.current) clearTimeout(hudToggleTimerRef.current);
    };
  }, []);

  const applyTransform = useCallback(
    (
      nextScale: number,
      nextX: number,
      nextY: number,
      animate = false,
      forceUiSync = false
    ) => {
      const clampedScale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextScale));
      const { width, height } = dimsRef.current;
      const cx = clampedScale <= 1.01 ? 0 : clampOffset(nextX, width, clampedScale);
      const cy = clampedScale <= 1.01 ? 0 : clampOffset(nextY, height, clampedScale);

      scaleRef.current = clampedScale;
      txRef.current = cx;
      tyRef.current = cy;

      const now = Date.now();
      if (forceUiSync || animate) {
        lastZoomUiUpdateRef.current = now;
        setDisplayZoom(clampedScale);
      }

      if (animate) {
        Animated.parallel([
          Animated.spring(scaleAnim, {
            toValue: clampedScale,
            stiffness: 260,
            damping: 26,
            mass: 0.8,
            useNativeDriver: true,
          }),
          Animated.spring(txAnim, {
            toValue: cx,
            stiffness: 260,
            damping: 26,
            mass: 0.8,
            useNativeDriver: true,
          }),
          Animated.spring(tyAnim, {
            toValue: cy,
            stiffness: 260,
            damping: 26,
            mass: 0.8,
            useNativeDriver: true,
          }),
        ]).start();
      } else {
        scaleAnim.setValue(clampedScale);
        txAnim.setValue(cx);
        tyAnim.setValue(cy);
      }
    },
    [scaleAnim, txAnim, tyAnim]
  );

  // Reset zoom cleanly whenever a different capture opens
  useEffect(() => {
    scaleRef.current = 1;
    txRef.current = 0;
    tyRef.current = 0;
    scaleAnim.setValue(1);
    txAnim.setValue(0);
    tyAnim.setValue(0);
    setDisplayZoom(1);
    setHudVisible(true);
  }, [item?.id, scaleAnim, txAnim, tyAnim]);

  const zoomResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponderCapture: () => true,
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
        onPanResponderGrant: (evt) => {
          const touches = evt.nativeEvent.touches;
          tapMovedRef.current = false;
          wasPinchingRef.current = false;
          pinchStartDistRef.current = null;
          pinchStartMidRef.current = null;
          if (touches.length >= 2) {
            wasPinchingRef.current = true;
            tapMovedRef.current = true;
            const dx = touches[0].pageX - touches[1].pageX;
            const dy = touches[0].pageY - touches[1].pageY;
            pinchStartDistRef.current = Math.max(10, Math.hypot(dx, dy));
            pinchStartScaleRef.current = scaleRef.current;
            pinchStartMidRef.current = {
              x: (touches[0].pageX + touches[1].pageX) / 2,
              y: (touches[0].pageY + touches[1].pageY) / 2,
            };
            pinchStartTxRef.current = txRef.current;
            pinchStartTyRef.current = tyRef.current;
            panStartRef.current = null;
          } else if (touches.length === 1) {
            panStartRef.current = {
              x: txRef.current,
              y: tyRef.current,
              touchX: touches[0].pageX,
              touchY: touches[0].pageY,
            };
            lastTapPosRef.current = { x: touches[0].pageX, y: touches[0].pageY };
          }
        },
        onPanResponderMove: (evt) => {
          const touches = evt.nativeEvent.touches;
          if (touches.length >= 2) {
            wasPinchingRef.current = true;
            tapMovedRef.current = true;
            const t0 = touches[0];
            const t1 = touches[1];
            const dist = Math.max(10, Math.hypot(t0.pageX - t1.pageX, t0.pageY - t1.pageY));
            const midX = (t0.pageX + t1.pageX) / 2;
            const midY = (t0.pageY + t1.pageY) / 2;

            if (pinchStartDistRef.current === null || !pinchStartMidRef.current) {
              pinchStartDistRef.current = dist;
              pinchStartScaleRef.current = scaleRef.current;
              pinchStartMidRef.current = { x: midX, y: midY };
              pinchStartTxRef.current = txRef.current;
              pinchStartTyRef.current = tyRef.current;
              return;
            }

            const { width, height } = dimsRef.current;
            const factor = dist / pinchStartDistRef.current;
            const nextScale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, pinchStartScaleRef.current * factor));
            const actualFactor = nextScale / pinchStartScaleRef.current;

            // Zoom smoothly toward the midpoint between the user's two fingers
            const cx = width / 2;
            const cy = height / 2;
            const focalRelX = pinchStartMidRef.current.x - cx - pinchStartTxRef.current;
            const focalRelY = pinchStartMidRef.current.y - cy - pinchStartTyRef.current;
            const nextX = midX - cx - focalRelX * actualFactor;
            const nextY = midY - cy - focalRelY * actualFactor;

            applyTransform(nextScale, nextX, nextY, false, false);
            return;
          }

          // Smooth 2->1 finger transition: re-anchor pan so image doesn't jump
          if (pinchStartDistRef.current !== null && touches.length === 1) {
            pinchStartDistRef.current = null;
            pinchStartMidRef.current = null;
            panStartRef.current = {
              x: txRef.current,
              y: tyRef.current,
              touchX: touches[0].pageX,
              touchY: touches[0].pageY,
            };
            return;
          }

          if (touches.length === 1 && panStartRef.current) {
            const dx = touches[0].pageX - panStartRef.current.touchX;
            const dy = touches[0].pageY - panStartRef.current.touchY;
            if (Math.hypot(dx, dy) > 6) {
              tapMovedRef.current = true;
            }
            if (scaleRef.current > 1.01) {
              applyTransform(
                scaleRef.current,
                panStartRef.current.x + dx,
                panStartRef.current.y + dy,
                false,
                false
              );
            }
          }
        },
        onPanResponderRelease: () => {
          const endedPinch = wasPinchingRef.current;
          pinchStartDistRef.current = null;
          pinchStartMidRef.current = null;
          panStartRef.current = null;
          wasPinchingRef.current = false;

          // Sync exact zoom label once gesture completes
          setDisplayZoom(scaleRef.current);

          if (!endedPinch && !tapMovedRef.current) {
            const now = Date.now();
            if (now - lastTapRef.current < 280) {
              if (hudToggleTimerRef.current) {
                clearTimeout(hudToggleTimerRef.current);
                hudToggleTimerRef.current = null;
              }
              lastTapRef.current = 0;
              if (scaleRef.current > 1.2) {
                applyTransform(1, 0, 0, true, true);
              } else {
                const { width, height } = dimsRef.current;
                const target = 3;
                const focalX = lastTapPosRef.current.x - width / 2;
                const focalY = lastTapPosRef.current.y - height / 2;
                applyTransform(target, -focalX * (target - 1), -focalY * (target - 1), true, true);
              }
            } else {
              lastTapRef.current = now;
              hudToggleTimerRef.current = setTimeout(() => {
                setHudVisible((v) => !v);
              }, 290);
            }
          }
        },
        onPanResponderTerminate: () => {
          pinchStartDistRef.current = null;
          pinchStartMidRef.current = null;
          panStartRef.current = null;
          wasPinchingRef.current = false;
          setDisplayZoom(scaleRef.current);
        },
      }),
    [applyTransform]
  );

  if (!item) return null;

  const handleShare = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      if (Platform.OS !== 'web' && (await Sharing.isAvailableAsync())) {
        const mimeType = item.type === 'video' ? 'video/mp4' : 'image/jpeg';
        await Sharing.shareAsync(item.uri, {
          mimeType,
          dialogTitle: `Share GridProof #${String(item.sequenceNumber).padStart(4, '0')}`,
          UTI: item.type === 'video' ? 'public.movie' : 'public.jpeg',
        });
      } else {
        await Share.share({
          message: formatTimestamp(item.timestamp, 24, false),
          url: item.uri,
        });
      }
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : 'Unable to share this file.';
      showAlert('Share Failed', msg);
    } finally {
      setSharing(false);
    }
  };

  const confirmDelete = () => {
    if (!onDelete) return;
    showAlert(
      `Remove #${String(item.sequenceNumber).padStart(4, '0')}?`,
      'Removes this item from the in-app gallery. Copies already saved in your phone Gallery stay safe.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            onDelete(item.id);
            onClose();
          },
        },
      ]
    );
  };

  const stepZoom = (delta: number) => {
    const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, scaleRef.current + delta));
    applyTransform(next, txRef.current, tyRef.current, true);
  };

  const metaParts = [
    item.width && item.height ? `${item.width}×${item.height}` : null,
    formatTimestamp(item.timestamp, 24, false),
    item.coordinates,
  ].filter(Boolean);

  return (
    <Modal
      visible={Boolean(item)}
      animationType="fade"
      transparent={false}
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        {/* FULL-SCREEN PINCH-TO-ZOOM PHOTO OR PLAYABLE VIDEO */}
        {item.type === 'photo' ? (
          <View
            collapsable={false}
            style={styles.previewWrap}
            {...zoomResponder.panHandlers}
          >
            <Animated.View
              pointerEvents="none"
              style={[
                styles.zoomLayer,
                {
                  transform: [
                    { translateX: txAnim },
                    { translateY: tyAnim },
                    { scale: scaleAnim },
                  ],
                },
              ]}
            >
              <Image
                source={{ uri: item.uri }}
                style={styles.previewImage}
                resizeMode="contain"
                fadeDuration={0}
              />
            </Animated.View>
          </View>
        ) : (
          <View style={styles.previewWrap}>
            <VideoPreviewPlayer key={item.uri} uri={item.uri} />
          </View>
        )}

        {/* TOP ACTIONS (ALWAYS RESPECTS SAFE AREA ON LARGE PHONES) */}
        {hudVisible && (
          <View
            pointerEvents="box-none"
            style={[
              styles.topBar,
              {
                top: Math.max(insets.top, 10) + 6,
                left: Math.max(12, insets.left + 8),
                right: Math.max(12, insets.right + 8),
              },
            ]}
          >
            {item.savedToLibrary ? (
              <View style={styles.statusPill}>
                <Ionicons name="checkmark-circle" size={14} color={COLORS.ok} />
                <Text maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} style={styles.savedText}>
                  SAVED
                </Text>
              </View>
            ) : saving ? (
              <View style={styles.statusPill}>
                <ActivityIndicator size="small" color={COLORS.accent} />
                <Text maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} style={styles.savingText}>
                  SAVING
                </Text>
              </View>
            ) : (
              <Pressable
                onPress={() => void onSave(item)}
                style={[styles.statusPill, styles.saveActionPill]}
                hitSlop={6}
              >
                <Ionicons name="download-outline" size={14} color={COLORS.accent} />
                <Text maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} style={styles.saveActionText}>
                  SAVE #{String(item.sequenceNumber).padStart(4, '0')}
                </Text>
              </Pressable>
            )}

            <View style={styles.topActions}>
              {item.type === 'photo' && onUseGhost && (
                <Pressable
                  onPress={() => onUseGhost(item.uri)}
                  style={styles.circleBtn}
                  hitSlop={6}
                  accessibilityLabel="Use as ghost alignment overlay"
                >
                  <Ionicons name="layers-outline" size={18} color={COLORS.accent} />
                </Pressable>
              )}
              <Pressable
                onPress={() => void handleShare()}
                style={styles.circleBtn}
                hitSlop={6}
                disabled={sharing}
                accessibilityLabel="Share capture"
              >
                {sharing ? (
                  <ActivityIndicator size="small" color={COLORS.textPrimary} />
                ) : (
                  <Ionicons name="share-outline" size={18} color={COLORS.textPrimary} />
                )}
              </Pressable>
              {onDelete && (
                <Pressable
                  onPress={confirmDelete}
                  style={styles.circleBtn}
                  hitSlop={6}
                  accessibilityLabel="Delete capture"
                >
                  <Ionicons name="trash-outline" size={18} color={COLORS.error} />
                </Pressable>
              )}
              <Pressable
                onPress={onClose}
                style={styles.circleBtn}
                hitSlop={6}
                accessibilityLabel="Close preview"
              >
                <Ionicons name="close" size={20} color={COLORS.textPrimary} />
              </Pressable>
            </View>
          </View>
        )}

        {/* BOTTOM ZOOM & QUALITY INSPECTION HUD (PHOTOS ONLY) */}
        {item.type === 'photo' && hudVisible && (
          <View
            pointerEvents="box-none"
            style={[
              styles.bottomHud,
              {
                bottom: Math.max(insets.bottom, 12) + 8,
                left: Math.max(12, insets.left + 8),
                right: Math.max(12, insets.right + 8),
              },
            ]}
          >
            {metaParts.length > 0 && (
              <View style={styles.metaPill}>
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}
                  style={styles.metaText}
                >
                  {metaParts.join('  ·  ')}
                </Text>
              </View>
            )}

            <View style={styles.zoomDeck}>
              <Pressable
                onPress={() => stepZoom(-0.75)}
                disabled={displayZoom <= MIN_ZOOM + 0.01}
                style={[
                  styles.zoomStepBtn,
                  displayZoom <= MIN_ZOOM + 0.01 && { opacity: 0.35 },
                ]}
                hitSlop={6}
                accessibilityLabel="Zoom out"
              >
                <Ionicons name="remove" size={18} color={COLORS.textPrimary} />
              </Pressable>

              <Pressable
                onPress={() => applyTransform(1, 0, 0, true)}
                style={styles.zoomReadoutPill}
                hitSlop={6}
                accessibilityLabel="Reset zoom"
              >
                <Ionicons name="search-outline" size={12} color={COLORS.accent} />
                <Text style={styles.zoomReadoutText}>
                  {displayZoom.toFixed(1)}×
                </Text>
              </Pressable>

              <Pressable
                onPress={() => stepZoom(0.75)}
                disabled={displayZoom >= MAX_ZOOM - 0.01}
                style={[
                  styles.zoomStepBtn,
                  displayZoom >= MAX_ZOOM - 0.01 && { opacity: 0.35 },
                ]}
                hitSlop={6}
                accessibilityLabel="Zoom in"
              >
                <Ionicons name="add" size={18} color={COLORS.accent} />
              </Pressable>

              <View style={styles.zoomDivider} />

              <View style={styles.presetGroup}>
                {ZOOM_PRESETS.map((p) => {
                  const active = Math.abs(displayZoom - p) < 0.25;
                  return (
                    <Pressable
                      key={p}
                      onPress={() => applyTransform(p, txRef.current, tyRef.current, true)}
                      style={[styles.presetBtn, active && styles.presetBtnActive]}
                      hitSlop={4}
                    >
                      <Text
                        style={[
                          styles.presetText,
                          active && styles.presetTextActive,
                        ]}
                      >
                        {p}×
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <Text style={styles.zoomHint}>
              Pinch or double-tap to zoom · Drag to inspect details · Tap to hide controls
            </Text>
          </View>
        )}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  previewWrap: {
    flex: 1,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  zoomLayer: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  topBar: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 20,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: RADII.pill,
    ...GLASS_PILL,
  },
  saveActionPill: {
    borderColor: COLORS.accentBorder,
    backgroundColor: COLORS.accentDim,
  },
  saveActionText: {
    fontFamily: FONTS.mono,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: COLORS.accent,
  },
  savedText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: COLORS.ok,
  },
  savingText: {
    fontFamily: FONTS.mono,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: COLORS.textPrimary,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  circleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    ...GLASS_PILL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomHud: {
    position: 'absolute',
    alignItems: 'center',
    gap: 8,
    zIndex: 20,
  },
  metaPill: {
    maxWidth: '100%',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    ...GLASS_PILL,
  },
  metaText: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    color: COLORS.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  zoomDeck: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    ...GLASS_PILL,
  },
  zoomStepBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomReadoutPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minWidth: 56,
    height: 32,
    paddingHorizontal: 8,
    borderRadius: 16,
    backgroundColor: COLORS.accentDim,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
    justifyContent: 'center',
  },
  zoomReadoutText: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.accent,
    fontVariant: ['tabular-nums'],
  },
  zoomDivider: {
    width: StyleSheet.hairlineWidth,
    height: 20,
    backgroundColor: COLORS.hairlineStrong,
    marginHorizontal: 3,
  },
  presetGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  presetBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  presetBtnActive: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  presetText: {
    fontFamily: FONTS.mono,
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  presetTextActive: {
    color: COLORS.black,
  },
  zoomHint: {
    fontFamily: FONTS.sans,
    fontSize: 10,
    color: 'rgba(248, 250, 252, 0.56)',
    textAlign: 'center',
  },
});
