import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  PanResponder,
  PixelRatio,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  Vibration,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Brightness from 'expo-brightness';
import {
  CameraView,
  useCameraPermissions,
  useMicrophonePermissions,
  type CameraType,
} from 'expo-camera';
import { File, Paths } from 'expo-file-system';
import {
  Asset,
  getPermissionsAsync as getMediaPermissionsAsync,
  requestPermissionsAsync as requestMediaPermissionsAsync,
} from 'expo-media-library';
import ViewShot, { type ViewShotRef } from 'react-native-view-shot';
import { useClock } from '../hooks/useClock';
import { useCompass } from '../hooks/useCompass';
import { useLocationData } from '../hooks/useLocationData';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { useWeather } from '../hooks/useWeather';
import { COLORS, FONTS, GLASS_PILL, MAX_CHROME_FONT_SCALE, RADII } from '../theme/tokens';
import {
  DEFAULT_CONFIG,
  EXPORT_RESOLUTION_PX,
  PHOTO_LOOKS,
  PRESETS,
  type CameraCaptureMode,
  type CapturedMediaItem,
  type FlashSetting,
  type PresetId,
  type TelemetrySnapshot,
  type TimerSeconds,
  type WatermarkConfig,
} from '../types/watermark';
import { embedExifIntoFile } from '../utils/exif';
import { formatCoordinates, formatRecordingDuration, formatTimestamp } from '../utils/formats';
import {
  loadConfig,
  loadGallery,
  saveConfig,
  saveGallery,
} from '../utils/storage';
import { showAlert } from './AppAlert';
import { CapturePreviewModal } from './CapturePreviewModal';
import { GalleryModal } from './GalleryModal';
import { GlassPressable } from './GlassPressable';
import { QuickFieldsSheet } from './QuickFieldsSheet';
import { SettingsSheet } from './SettingsSheet';
import { SpiritLevel } from './SpiritLevel';
import { WatermarkOverlay } from './WatermarkOverlay';

const ZOOM_STEPS = [
  { label: '1×', value: 0 },
  { label: '2×', value: 0.25 },
  { label: '3×', value: 0.46 },
  { label: '5×', value: 0.72 },
] as const;

function formatZoomLabel(zoomValue: number): string {
  const pts: [number, number][] = [
    [0, 1],
    [0.25, 2],
    [0.46, 3],
    [0.72, 5],
    [0.85, 6],
  ];
  if (zoomValue <= pts[0][0]) return '1.0×';
  for (let i = 1; i < pts.length; i += 1) {
    const [z1, x1] = pts[i - 1];
    const [z2, x2] = pts[i];
    if (zoomValue <= z2) {
      const t = (zoomValue - z1) / (z2 - z1);
      return `${(x1 + t * (x2 - x1)).toFixed(1)}×`;
    }
  }
  return '6.0×';
}

interface PendingComposite {
  rawUri: string;
  logicalW: number;
  logicalH: number;
  exportPxW: number;
  exportPxH: number;
  scaleMultiplier: number;
  safeTop: number;
  safeBottom: number;
  safeLeft: number;
  safeRight: number;
  config: WatermarkConfig;
  telemetry: TelemetrySnapshot;
  resolve: (result: { uri: string; width: number; height: number }) => void;
  reject: (err: unknown) => void;
}

export const CameraScreen: React.FC = () => {
  const { width: winWidth, height: winHeight } = useWindowDimensions();
  const insets = useSafeInsets();
  const isLandscape = winWidth > winHeight;

  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [micPermission, requestMicPermission] = useMicrophonePermissions();

  const [config, setConfig] = useState<WatermarkConfig>(DEFAULT_CONFIG);
  const [configLoaded, setConfigLoaded] = useState(false);

  const [facing, setFacing] = useState<CameraType>('back');
  const [flash, setFlash] = useState<FlashSetting>('off');
  const [torch, setTorch] = useState(false);
  const [mode, setMode] = useState<CameraCaptureMode>('picture');
  const [zoomValue, setZoomValue] = useState(0);
  const zoomRef = useRef(0);
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(0);

  const [focusPoint, setFocusPoint] = useState<{ x: number; y: number } | null>(null);
  const focusOpacity = useRef(new Animated.Value(0)).current;
  const focusScale = useRef(new Animated.Value(1.25)).current;

  const [countdown, setCountdown] = useState<number | null>(null);
  const countdownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [cameraReady, setCameraReady] = useState(false);
  const [autofocusLock, setAutofocusLock] = useState<'on' | 'off'>('off');
  const [bestPictureSize, setBestPictureSize] = useState<string | undefined>(undefined);
  const afTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [quickFieldsOpen, setQuickFieldsOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [scanMode, setScanMode] = useState(false);
  const [ghostUri, setGhostUri] = useState<string | null>(null);
  const [ghostOpacity, setGhostOpacity] = useState(0.28);
  const [capturing, setCapturing] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [batterySaver, setBatterySaver] = useState(false);
  const [toastText, setToastText] = useState<string | null>(null);

  const [galleryItems, setGalleryItems] = useState<CapturedMediaItem[]>([]);
  const [previewItem, setPreviewItem] = useState<CapturedMediaItem | null>(null);
  const [savingPreview, setSavingPreview] = useState(false);

  const [pendingComposite, setPendingComposite] = useState<PendingComposite | null>(null);
  const compositeRef = useRef<ViewShotRef | null>(null);
  const compositeLatchRef = useRef<{
    id: number;
    captured: boolean;
    photoReady: boolean;
    mapReady: boolean;
    logoReady: boolean;
    timeoutId: ReturnType<typeof setTimeout> | null;
  }>({
    id: 0,
    captured: false,
    photoReady: false,
    mapReady: true,
    logoReady: true,
    timeoutId: null,
  });
  const cameraRef = useRef<CameraView | null>(null);
  const prevBrightnessRef = useRef<number | null>(null);
  const lastTapRef = useRef<number>(0);
  const sequenceRef = useRef<number>(DEFAULT_CONFIG.sequenceNumber);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveConfigTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingConfigRef = useRef<WatermarkConfig | null>(null);
  const shutterFlash = useRef(new Animated.Value(0)).current;
  const shutterPulse = useRef(new Animated.Value(1)).current;
  const toastAnim = useRef(new Animated.Value(0)).current;

  const locationNeeded =
    config.showCoordinates ||
    config.showAddress ||
    config.showAltitude ||
    config.showSpeed ||
    config.showAccuracy ||
    config.waitForGps;

  const clock = useClock(
    Boolean(config.showMilliseconds),
    config.useNetworkTime,
    Boolean(config.showSeconds)
  );
  const location = useLocationData(configLoaded && locationNeeded);
  const modalActive =
    settingsOpen || quickFieldsOpen || galleryOpen || Boolean(previewItem) || batterySaver;
  const headingDeg = useCompass(
    configLoaded && !modalActive && (config.showCompass || config.showCompassDial)
  );
  const weather = useWeather(
    configLoaded && config.showWeather,
    location.latitude,
    location.longitude
  );

  const activeLookColor = useMemo(() => {
    const found = PHOTO_LOOKS.find((l) => l.id === config.photoLook);
    return found?.overlayColor ?? 'transparent';
  }, [config.photoLook]);

  const telemetry = useMemo<TelemetrySnapshot>(
    () => ({
      now: clock.now,
      networkSynced: clock.networkSynced,
      clockDriftSec: clock.clockDriftSec,
      latitude: location.latitude,
      longitude: location.longitude,
      altitude: location.altitude,
      speedMs: location.speedMs,
      accuracy: location.accuracy,
      address: location.address,
      headingDeg,
      weatherTempC: weather.tempC,
      weatherLabel: weather.label,
      locationMocked: location.mocked,
      locationStatus: location.status,
      sequenceNumber: config.sequenceNumber,
    }),
    [
      clock.now,
      clock.networkSynced,
      clock.clockDriftSec,
      location.latitude,
      location.longitude,
      location.altitude,
      location.speedMs,
      location.accuracy,
      location.address,
      location.mocked,
      location.status,
      headingDeg,
      weather.tempC,
      weather.label,
      config.sequenceNumber,
    ]
  );

  // Load persisted config & in-app gallery on mount, ensuring sequence # never duplicates
  useEffect(() => {
    void Promise.all([loadConfig(), loadGallery()]).then(([loaded, items]) => {
      const maxExisting = items.reduce(
        (max, it) => Math.max(max, Number(it.sequenceNumber) || 0),
        0
      );
      const nextSeq = Math.max(loaded.sequenceNumber || 1, maxExisting + 1);
      sequenceRef.current = nextSeq;
      setConfig({ ...loaded, sequenceNumber: nextSeq });
      setGalleryItems(items);
      setConfigLoaded(true);
    });
  }, []);

  // Keep synchronous ref aligned if user manually resets sequence counter in Settings
  useEffect(() => {
    sequenceRef.current = config.sequenceNumber;
  }, [config.sequenceNumber]);

  const addToGallery = useCallback((item: CapturedMediaItem) => {
    setGalleryItems((prev) => {
      const next = [item, ...prev.filter((x) => x.id !== item.id)];
      void saveGallery(next);
      return next;
    });
  }, []);

  const updateGalleryItem = useCallback((updated: CapturedMediaItem) => {
    setGalleryItems((prev) => {
      const next = prev.map((x) => (x.id === updated.id ? updated : x));
      void saveGallery(next);
      return next;
    });
  }, []);

  const deleteFromGallery = useCallback((id: string) => {
    setGalleryItems((prev) => {
      const next = prev.filter((x) => x.id !== id);
      void saveGallery(next);
      return next;
    });
  }, []);

  // Persist config updates with debounced storage writes so slider drags stay 60/120fps smooth
  const updateConfig = useCallback((patch: Partial<WatermarkConfig>) => {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      pendingConfigRef.current = next;
      if (saveConfigTimerRef.current) clearTimeout(saveConfigTimerRef.current);
      saveConfigTimerRef.current = setTimeout(() => {
        if (pendingConfigRef.current) {
          void saveConfig(pendingConfigRef.current);
          pendingConfigRef.current = null;
        }
      }, 220);
      return next;
    });
  }, []);

  const applyPreset = useCallback(
    (presetId: PresetId) => {
      const preset = PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      if (Platform.OS === 'android' || Platform.OS === 'ios') {
        Vibration.vibrate(10);
      }
      updateConfig({ presetId, ...preset.overrides });
      showToast(`${preset.label} PROFILE`);
    },
    [updateConfig]
  );

  const showToast = useCallback((msg: string, ms = 1800) => {
    setToastText(msg);
    toastAnim.stopAnimation();
    toastAnim.setValue(0);
    Animated.spring(toastAnim, {
      toValue: 1,
      stiffness: 420,
      damping: 26,
      mass: 0.7,
      useNativeDriver: true,
    }).start();
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      Animated.timing(toastAnim, {
        toValue: 0,
        duration: 160,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) setToastText(null);
      });
    }, ms);
  }, [toastAnim]);

  // Restore system brightness when unmounting
  useEffect(() => {
    return () => {
      if (prevBrightnessRef.current !== null) {
        void Brightness.restoreSystemBrightnessAsync();
      }
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      if (afTimerRef.current) clearTimeout(afTimerRef.current);
      if (saveConfigTimerRef.current) {
        clearTimeout(saveConfigTimerRef.current);
        if (pendingConfigRef.current) {
          void saveConfig(pendingConfigRef.current);
          pendingConfigRef.current = null;
        }
      }
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
      if (compositeLatchRef.current.timeoutId) {
        clearTimeout(compositeLatchRef.current.timeoutId);
      }
    };
  }, []);

  // Video recording timer
  useEffect(() => {
    if (!recording) {
      setRecordSeconds(0);
      return;
    }
    const id = setInterval(() => {
      setRecordSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [recording]);

  const toggleBatterySaver = useCallback(async () => {
    try {
      if (!batterySaver) {
        const current = await Brightness.getBrightnessAsync();
        prevBrightnessRef.current = current;
        await Brightness.setBrightnessAsync(
          Math.max(0.01, Math.min(0.5, config.saverBrightness))
        );
        setBatterySaver(true);
      } else {
        await Brightness.restoreSystemBrightnessAsync();
        prevBrightnessRef.current = null;
        setBatterySaver(false);
      }
      Vibration.vibrate(12);
    } catch {
      setBatterySaver((prev) => !prev);
    }
  }, [batterySaver, config.saverBrightness]);

  const showFocusReticle = useCallback(
    (x: number, y: number) => {
      setFocusPoint({ x, y });
      // Trigger a crisp hardware autofocus pulse (lock briefly, then resume continuous AF)
      setAutofocusLock('on');
      if (afTimerRef.current) clearTimeout(afTimerRef.current);
      afTimerRef.current = setTimeout(() => {
        setAutofocusLock('off');
      }, 2200);
      focusOpacity.setValue(1);
      focusScale.setValue(1.25);
      Animated.parallel([
        Animated.timing(focusScale, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(550),
          Animated.timing(focusOpacity, {
            toValue: 0,
            duration: 280,
            useNativeDriver: true,
          }),
        ]),
      ]).start();
    },
    [focusOpacity, focusScale]
  );

  const handleViewfinderTap = useCallback(
    (evt?: GestureResponderEvent) => {
      if (settingsOpen) {
        setSettingsOpen(false);
        return;
      }
      const now = Date.now();
      if (now - lastTapRef.current < 300) {
        lastTapRef.current = 0;
        void toggleBatterySaver();
      } else {
        lastTapRef.current = now;
        if (evt?.nativeEvent) {
          showFocusReticle(evt.nativeEvent.locationX, evt.nativeEvent.locationY);
        }
      }
    },
    [settingsOpen, showFocusReticle, toggleBatterySaver]
  );

  const pinchResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: (evt) => evt.nativeEvent.touches.length >= 2,
        onMoveShouldSetPanResponder: (evt) => evt.nativeEvent.touches.length >= 2,
        onPanResponderMove: (evt) => {
          const touches = evt.nativeEvent.touches;
          if (touches.length < 2) return;
          const dx = touches[0].pageX - touches[1].pageX;
          const dy = touches[0].pageY - touches[1].pageY;
          const dist = Math.hypot(dx, dy);
          if (pinchStartDistRef.current === null) {
            pinchStartDistRef.current = dist;
            pinchStartZoomRef.current = zoomRef.current;
            return;
          }
          const delta = (dist - pinchStartDistRef.current) / 360;
          const nextZoom = Math.max(0, Math.min(0.85, pinchStartZoomRef.current + delta));
          if (Math.abs(nextZoom - zoomRef.current) < 0.006) return;
          zoomRef.current = nextZoom;
          setZoomValue(nextZoom);
        },
        onPanResponderRelease: () => {
          pinchStartDistRef.current = null;
        },
        onPanResponderTerminate: () => {
          pinchStartDistRef.current = null;
        },
      }),
    []
  );

  const saveUriToLibrary = useCallback(
    async (uri: string): Promise<{ saved: boolean; permanentUri: string }> => {
      if (Platform.OS === 'web') {
        return { saved: false, permanentUri: uri };
      }
      const fileUri =
        uri.startsWith('file://') || uri.startsWith('content://')
          ? uri
          : `file://${uri}`;
      try {
        // Request write-only first (reliable in Android 14/15 Expo Go without full READ_MEDIA_IMAGES)
        let perm = await getMediaPermissionsAsync(true);
        if (!perm.granted) {
          perm = await requestMediaPermissionsAsync(true);
        }
        if (!perm.granted) {
          perm = await requestMediaPermissionsAsync(false, ['photo', 'video']);
        }
        if (!perm.granted) {
          showAlert(
            'Gallery Permission Required',
            'Please allow Photos & Media permission in Android Settings so GridProof can auto-save to your Gallery.'
          );
          return { saved: false, permanentUri: fileUri };
        }

        try {
          const asset = await Asset.create(fileUri);
          try {
            const assetUri = await asset.getUri();
            return { saved: true, permanentUri: assetUri || fileUri };
          } catch {
            return { saved: true, permanentUri: fileUri };
          }
        } catch {
          // Fallback to legacy createAssetAsync (returns permanent MediaStore URI unlike void saveToLibraryAsync)
          try {
            const legacy = await import('expo-media-library/legacy');
            const legacyAsset = await legacy.createAssetAsync(fileUri);
            return { saved: true, permanentUri: legacyAsset?.uri || fileUri };
          } catch {
            const legacy = await import('expo-media-library/legacy');
            await legacy.saveToLibraryAsync(fileUri);
            let persistentUri = fileUri;
            try {
              const ext = fileUri.toLowerCase().includes('.mp4') ? 'mp4' : 'jpg';
              const src = new File(fileUri);
              const dest = new File(Paths.document, `capture-${Date.now()}.${ext}`);
              await src.copy(dest, { overwrite: true });
              persistentUri = dest.uri;
            } catch {
              // Keep original URI if document copy fails
            }
            return { saved: true, permanentUri: persistentUri };
          }
        }
      } catch (err) {
        const msg = err instanceof Error && err.message ? err.message : 'Unable to save to phone Gallery.';
        showAlert('Auto-Save Failed', msg);
        return { saved: false, permanentUri: fileUri };
      }
    },
    []
  );

  const handleOpenQuickEdit = useCallback(() => setQuickFieldsOpen(true), []);
  const handleCloseQuickFields = useCallback(() => setQuickFieldsOpen(false), []);
  const handleCloseSettings = useCallback(() => setSettingsOpen(false), []);
  const handleCloseGallery = useCallback(() => setGalleryOpen(false), []);
  const handleClosePreview = useCallback(() => setPreviewItem(null), []);
  const handleRefreshGps = useCallback(() => {
    showToast('CHECKING GPS...', 1500);
    void location.refreshLocation().then((msg) => showToast(msg, 2200));
  }, [location, showToast]);
  const handleStartScan = useCallback(() => {
    setQuickFieldsOpen(false);
    setSettingsOpen(false);
    setScanMode(true);
  }, []);
  const handleOpenSettingsFromQuick = useCallback(() => {
    setQuickFieldsOpen(false);
    setSettingsOpen(true);
  }, []);
  const handleResetSettings = useCallback(() => {
    updateConfig(DEFAULT_CONFIG);
    showToast('RESET TO DEFAULTS');
  }, [showToast, updateConfig]);
  const handleSelectGalleryItem = useCallback((item: CapturedMediaItem) => {
    setGalleryOpen(false);
    setPreviewItem(item);
  }, []);
  const handleUseGhost = useCallback(
    (uri: string) => {
      setGhostUri(uri);
      setPreviewItem(null);
      showToast('GHOST ALIGNMENT ON', 1600);
    },
    [showToast]
  );

  const triggerShutterFlash = useCallback(() => {
    shutterFlash.setValue(0.3);
    shutterPulse.setValue(0.88);
    Animated.parallel([
      Animated.timing(shutterFlash, {
        toValue: 0,
        duration: 95,
        useNativeDriver: true,
      }),
      Animated.spring(shutterPulse, {
        toValue: 1,
        stiffness: 440,
        damping: 18,
        mass: 0.65,
        useNativeDriver: true,
      }),
    ]).start();
  }, [shutterFlash, shutterPulse]);

  const bottomSafePad = Math.max(insets.bottom, 10) + 6;
  const topSafePad = Math.max(insets.top, 8) + 4;

  // True full-bleed camera dimensions (edge-to-edge maximum live view!)
  const viewfinderWidth = winWidth;
  const viewfinderHeight = winHeight;

  // Safe inner inset box inside full-bleed view — dynamically expands when Presets Bar is shown
  const presetsExtraH = config.showPresetsBar ? 44 : 0;
  const watermarkSafeTop = topSafePad + 48;
  const watermarkSafeBottom = bottomSafePad + 130 + presetsExtraH;

  const compositePhotoWithWatermark = useCallback(
    (
      rawUri: string,
      _photoW: number,
      _photoH: number,
      snapshot: TelemetrySnapshot,
      cfgSnapshot: WatermarkConfig
    ): Promise<{ uri: string; width: number; height: number }> => {
      const maxEdge = EXPORT_RESOLUTION_PX[cfgSnapshot.exportResolution] ?? 2200;
      // Respect user-selected aspect ratio while strictly matching device orientation
      let exportPxW: number;
      let exportPxH: number;
      if (cfgSnapshot.aspectRatio === '1:1') {
        exportPxW = maxEdge;
        exportPxH = maxEdge;
      } else {
        const longOverShort = cfgSnapshot.aspectRatio === '4:3' ? 4 / 3 : 16 / 9;
        if (isLandscape) {
          exportPxW = maxEdge;
          exportPxH = Math.max(640, Math.round(maxEdge / longOverShort));
        } else {
          exportPxH = maxEdge;
          exportPxW = Math.max(640, Math.round(maxEdge / longOverShort));
        }
      }

      const pr = Math.max(1, PixelRatio.get());
      const logicalW = Math.round(exportPxW / pr);
      const logicalH = Math.round(exportPxH / pr);
      const scaleMultiplier = Math.max(
        0.85,
        Math.min(3.5, logicalW / Math.max(1, viewfinderWidth))
      );

      const needMap =
        cfgSnapshot.showMiniMap &&
        snapshot.latitude !== null &&
        snapshot.longitude !== null;
      const needLogo =
        cfgSnapshot.showCornerLogo &&
        cfgSnapshot.cornerLogoSource === 'custom' &&
        Boolean(cfgSnapshot.logoUri);

      return new Promise((resolve, reject) => {
        if (compositeLatchRef.current.timeoutId) {
          clearTimeout(compositeLatchRef.current.timeoutId);
        }
        const jobId = compositeLatchRef.current.id + 1;
        compositeLatchRef.current = {
          id: jobId,
          captured: false,
          photoReady: false,
          mapReady: !needMap,
          logoReady: !needLogo,
          timeoutId: null,
        };
        setPendingComposite({
          rawUri,
          logicalW,
          logicalH,
          exportPxW,
          exportPxH,
          scaleMultiplier,
          safeTop: watermarkSafeTop,
          safeBottom: watermarkSafeBottom,
          safeLeft: insets.left,
          safeRight: insets.right,
          config: cfgSnapshot,
          telemetry: snapshot,
          resolve,
          reject,
        });
      });
    },
    [insets.left, insets.right, isLandscape, viewfinderWidth, watermarkSafeBottom, watermarkSafeTop]
  );

  const runCompositeCapture = useCallback(
    (expectedJobId: number) => {
      if (!pendingComposite) return;
      const latch = compositeLatchRef.current;
      if (latch.id !== expectedJobId || latch.captured) return;
      latch.captured = true;
      if (latch.timeoutId) {
        clearTimeout(latch.timeoutId);
        latch.timeoutId = null;
      }
      const job = pendingComposite;
      requestAnimationFrame(() => {
        setTimeout(async () => {
          try {
            if (!compositeRef.current) {
              throw new Error('Compositor unavailable');
            }
            const uri = await compositeRef.current.capture();
            job.resolve({ uri, width: job.exportPxW, height: job.exportPxH });
          } catch (err) {
            job.reject(err);
          } finally {
            setPendingComposite(null);
          }
        }, 16);
      });
    },
    [pendingComposite]
  );

  const signalCompositePart = useCallback(
    (part: 'photo' | 'map' | 'logo') => {
      const latch = compositeLatchRef.current;
      if (latch.captured) return;
      if (part === 'photo') latch.photoReady = true;
      if (part === 'map') latch.mapReady = true;
      if (part === 'logo') latch.logoReady = true;

      const jobId = latch.id;
      if (latch.photoReady && latch.mapReady && latch.logoReady) {
        runCompositeCapture(jobId);
      } else if (part === 'photo' && !latch.timeoutId) {
        // Bounded safety wait for remote map tiles / custom logo so offline shots never hang
        latch.timeoutId = setTimeout(() => {
          runCompositeCapture(jobId);
        }, 1200);
      }
    },
    [runCompositeCapture]
  );

  // Automatically pick the highest native sensor pictureSize matching the chosen aspect ratio
  const pickBestPictureSize = useCallback(async () => {
    if (!cameraRef.current || Platform.OS === 'web') return;
    try {
      const sizes = await cameraRef.current.getAvailablePictureSizesAsync();
      if (!Array.isArray(sizes) || sizes.length === 0) {
        setBestPictureSize(undefined);
        return;
      }
      const targetRatio =
        config.aspectRatio === '1:1'
          ? 1
          : config.aspectRatio === '16:9'
            ? 16 / 9
            : 4 / 3;
      const parsed = sizes
        .map((raw) => {
          const [wStr, hStr] = raw.split('x');
          const w = Number(wStr);
          const h = Number(hStr);
          if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;
          const long = Math.max(w, h);
          const short = Math.min(w, h);
          const ratio = long / short;
          return { raw, pixels: w * h, long, ratioDiff: Math.abs(ratio - targetRatio) };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        // Stay within safe memory/decoder bounds (~16MP max so mid-range phones never lag/OOM)
        .filter((x) => x.long <= 4608 && x.ratioDiff < 0.14);

      if (parsed.length === 0) {
        setBestPictureSize(undefined);
        return;
      }
      parsed.sort((a, b) => b.pixels - a.pixels);
      setBestPictureSize(parsed[0].raw);
    } catch {
      setBestPictureSize(undefined);
    }
  }, [config.aspectRatio]);

  useEffect(() => {
    if (cameraReady) {
      void pickBestPictureSize();
    }
  }, [cameraReady, facing, pickBestPictureSize]);

  const executePhotoCapture = useCallback(async () => {
    if (!cameraRef.current || !cameraReady || capturing) return;
    setCapturing(true);
    Vibration.vibrate(14);
    triggerShutterFlash();

    // Reserve the next unique sequence number synchronously so rapid shots never repeat #0001
    const reservedSeq = sequenceRef.current;
    sequenceRef.current = reservedSeq + 1;
    updateConfig({ sequenceNumber: reservedSeq + 1 });

    const snapshot: TelemetrySnapshot = {
      ...telemetry,
      sequenceNumber: reservedSeq,
      now: new Date(telemetry.now.getTime()),
    };

    try {
      const additionalExif: Record<string, string | number> = {};
      if (config.embedExif) {
        if (snapshot.latitude !== null && snapshot.longitude !== null) {
          additionalExif.GPSLatitude = snapshot.latitude;
          additionalExif.GPSLongitude = snapshot.longitude;
        }
        const descParts = [
          config.showProjectName ? config.projectName : null,
          config.showAssetTag && config.assetTag
            ? `${config.assetPrefix || 'ASSET'}:${config.assetTag}`
            : null,
          config.showPtwNumber && config.ptwNumber ? `PTW:${config.ptwNumber}` : null,
          config.showReadings && config.readingValue
            ? `${config.readingLabel || 'READ'}:${config.readingValue}`
            : null,
          config.photoPhase !== 'none' ? `PHASE:${config.photoPhase.toUpperCase()}` : null,
          config.defectStatus !== 'none'
            ? `CAT:${config.defectStatus.toUpperCase()}`
            : null,
          config.showInspector && config.inspectorName
            ? `${config.inspectorPrefix || 'EMP'}:${config.inspectorName}`
            : null,
          config.showNoteLabel ? config.noteLabel : null,
          `${config.sequencePrefix ?? '#'}${String(snapshot.sequenceNumber).padStart(4, '0')}`,
          snapshot.address,
          config.showCustomText ? config.customText : null,
        ].filter(Boolean);
        if (descParts.length > 0) {
          additionalExif.ImageDescription = descParts.join(' | ');
          additionalExif.UserComment = descParts.join(' | ');
        }
      }

      // Minimal AE settle when torch/flash is engaged
      if (torch || flash !== 'off') {
        await new Promise((res) => setTimeout(res, 40));
      }

      const photo = await cameraRef.current.takePictureAsync({
        quality: 1,
        skipProcessing: false,
        shutterSound: config.shutterSound,
        exif: config.embedExif,
        additionalExif:
          config.embedExif && Object.keys(additionalExif).length > 0
            ? additionalExif
            : undefined,
      });

      let stamped: { uri: string; width: number; height: number };
      try {
        stamped = await compositePhotoWithWatermark(
          photo.uri,
          photo.width,
          photo.height,
          snapshot,
          { ...config }
        );
      } catch {
        // Safe fallback on low-RAM phones if 3840px capture hits memory ceiling
        stamped = await compositePhotoWithWatermark(
          photo.uri,
          photo.width,
          photo.height,
          snapshot,
          { ...config, exportResolution: 'high' }
        );
      }

      // Re-inject real GPS, altitude, timestamp & audit EXIF into the stamped JPEG
      // (react-native-view-shot renders a fresh JPEG and drops source EXIF tags)
      if (config.embedExif) {
        await embedExifIntoFile(stamped.uri, {
          latitude: snapshot.latitude,
          longitude: snapshot.longitude,
          altitude: snapshot.altitude,
          timestamp: snapshot.now,
          description:
            typeof additionalExif.ImageDescription === 'string'
              ? additionalExif.ImageDescription
              : undefined,
          userComment:
            typeof additionalExif.UserComment === 'string'
              ? additionalExif.UserComment
              : undefined,
          software: 'GridProof',
        });
      }

      const itemId = String(Date.now());
      const initialItem: CapturedMediaItem = {
        id: itemId,
        uri: stamped.uri,
        type: 'photo',
        timestamp: snapshot.now,
        coordinates: formatCoordinates(
          snapshot.latitude,
          snapshot.longitude,
          config.coordFormat,
          config.coordDecimals,
          config.showCoordLabels
        ),
        address: snapshot.address,
        sequenceNumber: snapshot.sequenceNumber,
        width: stamped.width,
        height: stamped.height,
        summary: [
          config.showProjectName ? config.projectName : null,
          config.showAssetTag && config.assetTag
            ? `${config.assetPrefix || 'ASSET'} ${config.assetTag}`
            : null,
          config.showPtwNumber && config.ptwNumber ? `PTW ${config.ptwNumber}` : null,
          config.showReadings && config.readingValue
            ? `${config.readingLabel || 'READ'}: ${config.readingValue}`
            : null,
          config.defectStatus !== 'none' ? config.defectStatus.toUpperCase() : null,
          config.photoPhase !== 'none' ? config.photoPhase.toUpperCase() : null,
        ]
          .filter(Boolean)
          .join(' | '),
        savedToLibrary: false,
      };

      // Instant preview! Save to Android MediaStore in the background only if Auto-Save is enabled.
      addToGallery(initialItem);
      setPreviewItem(initialItem);
      setCapturing(false);

      if (config.autoSave) {
        setSavingPreview(true);
        void saveUriToLibrary(stamped.uri).then((res) => {
          setSavingPreview(false);
          if (res.saved) {
            const updated: CapturedMediaItem = {
              ...initialItem,
              uri: res.permanentUri,
              savedToLibrary: true,
            };
            updateGalleryItem(updated);
            setPreviewItem((curr) => (curr && curr.id === itemId ? updated : curr));
          }
        });
      }
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : 'CAPTURE FAILED';
      showToast(msg.slice(0, 42), 3000);
      setCapturing(false);
    }
  }, [
    addToGallery,
    cameraReady,
    capturing,
    compositePhotoWithWatermark,
    config,
    flash,
    saveUriToLibrary,
    showToast,
    telemetry,
    torch,
    triggerShutterFlash,
    updateConfig,
    updateGalleryItem,
  ]);

  const startCountdownThenCapture = useCallback(() => {
    if (countdown !== null) {
      if (countdownTimerRef.current) {
        clearInterval(countdownTimerRef.current);
        countdownTimerRef.current = null;
      }
      setCountdown(null);
      showToast('TIMER CANCELLED');
      return;
    }

    if (config.timerSeconds === 0) {
      void executePhotoCapture();
      return;
    }

    let remaining = config.timerSeconds;
    setCountdown(remaining);
    Vibration.vibrate(10);
    countdownTimerRef.current = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        if (countdownTimerRef.current) {
          clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
        }
        setCountdown(null);
        void executePhotoCapture();
      } else {
        setCountdown(remaining);
        Vibration.vibrate(10);
      }
    }, 1000);
  }, [config.timerSeconds, countdown, executePhotoCapture, showToast]);

  const handlePhotoShutter = useCallback(() => {
    if (
      config.waitForGps &&
      (config.showCoordinates || config.showAddress) &&
      telemetry.locationStatus !== 'locked'
    ) {
      showAlert(
        'GPS Still Acquiring',
        'No locked coordinates yet. Wait for lock or capture now?',
        [
          { text: 'Wait', style: 'cancel' },
          { text: 'Capture Anyway', onPress: () => startCountdownThenCapture() },
        ]
      );
      return;
    }
    startCountdownThenCapture();
  }, [
    config.showAddress,
    config.showCoordinates,
    config.waitForGps,
    startCountdownThenCapture,
    telemetry.locationStatus,
  ]);

  const handleVideoToggle = useCallback(async () => {
    if (!cameraRef.current || !cameraReady) return;
    if (recording) {
      cameraRef.current.stopRecording();
      return;
    }

    if (!config.muteVideo && !micPermission?.granted) {
      const req = await requestMicPermission();
      if (!req.granted) {
        showToast('MIC DENIED — MUTED');
      }
    }

    try {
      setRecording(true);
      Vibration.vibrate(20);
      const result = await cameraRef.current.recordAsync({ maxDuration: 600 });
      setRecording(false);
      if (result?.uri) {
        const videoSeq = sequenceRef.current;
        sequenceRef.current = videoSeq + 1;
        updateConfig({ sequenceNumber: videoSeq + 1 });

        const itemId = String(Date.now());
        const initialItem: CapturedMediaItem = {
          id: itemId,
          uri: result.uri,
          type: 'video',
          timestamp: new Date(),
          coordinates: formatCoordinates(
            telemetry.latitude,
            telemetry.longitude,
            config.coordFormat,
            config.coordDecimals,
            config.showCoordLabels
          ),
          address: telemetry.address,
          sequenceNumber: videoSeq,
          savedToLibrary: false,
        };
        addToGallery(initialItem);
        setPreviewItem(initialItem);
        if (config.autoSave) {
          setSavingPreview(true);
          void saveUriToLibrary(result.uri).then((res) => {
            setSavingPreview(false);
            if (res.saved) {
              const updated = {
                ...initialItem,
                uri: res.permanentUri,
                savedToLibrary: true,
              };
              updateGalleryItem(updated);
              setPreviewItem((curr) => (curr && curr.id === itemId ? updated : curr));
            }
          });
        }
      }
    } catch {
      setRecording(false);
      showToast('RECORD ERROR');
    }
  }, [
    addToGallery,
    cameraReady,
    config.autoSave,
    config.coordDecimals,
    config.coordFormat,
    config.muteVideo,
    config.sequenceNumber,
    config.showCoordLabels,
    config.showSequenceNumber,
    micPermission?.granted,
    recording,
    requestMicPermission,
    saveUriToLibrary,
    showToast,
    telemetry.address,
    telemetry.latitude,
    telemetry.longitude,
    updateConfig,
  ]);

  const handleManualSave = useCallback(
    async (item: CapturedMediaItem) => {
      setSavingPreview(true);
      const res = await saveUriToLibrary(item.uri);
      setSavingPreview(false);
      if (res.saved) {
        const updated = {
          ...item,
          uri: res.permanentUri,
          savedToLibrary: true,
        };
        setPreviewItem(updated);
        updateGalleryItem(updated);
        showToast('SAVED TO PHONE & APP');
      }
    },
    [saveUriToLibrary, showToast, updateGalleryItem]
  );

  const cycleFlash = () => {
    setTorch(false);
    setFlash((prev) => {
      const next = prev === 'off' ? 'auto' : prev === 'auto' ? 'on' : 'off';
      showToast(`FLASH ${next.toUpperCase()}`, 1200);
      return next;
    });
  };

  const toggleTorch = () => {
    if (facing === 'front') {
      showToast('TORCH UNAVAILABLE (FRONT)', 1500);
      return;
    }
    setTorch((prev) => {
      const next = !prev;
      if (next) {
        setFlash('off'); // Prevent Android CameraX torch + flash deadlock
      }
      showToast(next ? 'TORCH ON' : 'TORCH OFF', 1200);
      return next;
    });
  };

  const cycleTimer = () => {
    const seq: TimerSeconds[] = [0, 3, 5, 10];
    const next = seq[(seq.indexOf(config.timerSeconds) + 1) % seq.length];
    updateConfig({ timerSeconds: next });
    showToast(next === 0 ? 'TIMER OFF' : `TIMER ${next}S`, 1200);
  };

  // Loading permission state
  if (!cameraPermission) {
    return (
      <View style={styles.centerScreen}>
        <ActivityIndicator color={COLORS.accent} size="small" />
      </View>
    );
  }

  // Camera permission onboarding
  if (!cameraPermission.granted) {
    return (
      <View
        style={[
          styles.centerScreen,
          {
            paddingTop: topSafePad,
            paddingBottom: bottomSafePad,
            paddingLeft: Math.max(24, insets.left),
            paddingRight: Math.max(24, insets.right),
          },
        ]}
      >
        <View style={styles.permissionCard}>
          <Ionicons name="aperture-outline" size={38} color={COLORS.accent} />
          <Text style={styles.permissionTitle}>CAMERA ACCESS</Text>
          <Text style={styles.permissionBody}>
            Grant camera permission to preview the live viewfinder and stamp real-time date, GPS, and field telemetry onto captures.
          </Text>
          <Pressable
            onPress={() => void requestCameraPermission()}
            style={styles.permissionBtn}
          >
            <Text style={styles.permissionBtnText}>ENABLE CAMERA</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const gpsLedColor =
    telemetry.locationStatus === 'locked'
      ? COLORS.ok
      : telemetry.locationStatus === 'acquiring'
        ? COLORS.warn
        : COLORS.error;

  const lastCapture = galleryItems[0] ?? null;

  const gpsLabel =
    telemetry.locationStatus === 'locked'
      ? telemetry.accuracy !== null
        ? `GPS ±${Math.round(telemetry.accuracy)}M`
        : 'GPS LOCK'
      : location.servicesDisabled
        ? 'GPS OFF'
        : telemetry.locationStatus === 'acquiring'
          ? 'GPS...'
          : telemetry.locationStatus === 'denied'
            ? 'ALLOW GPS'
            : 'RETRY GPS';

  return (
    <View style={styles.root}>
      {/* TRUE FULL-BLEED EDGE-TO-EDGE CAMERA VIEWFINDER */}
      <View
        {...pinchResponder.panHandlers}
        style={StyleSheet.absoluteFill}
      >
        <Pressable
          onPress={handleViewfinderTap}
          style={StyleSheet.absoluteFill}
        >
          <CameraView
            ref={cameraRef}
            style={StyleSheet.absoluteFill}
            facing={facing}
            flash={
              torch
                ? 'off'
                : facing === 'front' && flash === 'on'
                  ? 'screen'
                  : flash
            }
            enableTorch={torch && facing === 'back'}
            mode={mode}
            autofocus={autofocusLock}
            videoQuality="1080p"
            mute={config.muteVideo}
            mirror={config.mirrorFront}
            zoom={zoomValue}
            pictureSize={bestPictureSize}
            ratio={bestPictureSize ? undefined : config.aspectRatio}
            onCameraReady={() => setCameraReady(true)}
            onMountError={(e) => showToast(e.message || 'CAMERA ERROR', 3200)}
            barcodeScannerSettings={
              scanMode
                ? { barcodeTypes: ['qr', 'code128', 'code39', 'ean13', 'datamatrix'] }
                : undefined
            }
            onBarcodeScanned={
              scanMode
                ? (result) => {
                    const scanned = (result.data || '').trim();
                    if (!scanned) return;
                    setScanMode(false);
                    Vibration.vibrate(25);
                    updateConfig({
                      showAssetTag: true,
                      assetTag: scanned.slice(0, 32),
                    });
                    showToast(`ASSET: ${scanned.slice(0, 24)}`, 2600);
                  }
                : undefined
            }
            animateShutter={false}
          />

          {/* Before / After Ghost Alignment Overlay (live guide only — NEVER burned into photo) */}
          {ghostUri && !scanMode && (
            <Image
              pointerEvents="none"
              source={{ uri: ghostUri }}
              style={[StyleSheet.absoluteFill, { opacity: ghostOpacity }]}
              resizeMode="cover"
              fadeDuration={0}
            />
          )}

          {/* Active QR Asset Scanner Reticle */}
          {scanMode && (
            <View pointerEvents="none" style={styles.scanOverlay}>
              <View style={styles.scanBox} />
              <Text style={styles.scanHint}>ALIGN ASSET QR / BARCODE</Text>
            </View>
          )}

          {/* Subtle Photo Look / Tone Veil */}
          {activeLookColor !== 'transparent' && (
            <View
              pointerEvents="none"
              style={[StyleSheet.absoluteFill, { backgroundColor: activeLookColor }]}
            />
          )}

          {/* Subtle Rule-of-Thirds Hairline Grid */}
          {config.showGrid && (
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <View style={[styles.gridLineV, { left: '33.33%' }]} />
              <View style={[styles.gridLineV, { left: '66.66%' }]} />
              <View style={[styles.gridLineH, { top: '33.33%' }]} />
              <View style={[styles.gridLineH, { top: '66.66%' }]} />
            </View>
          )}

          {/* Isolated Horizon Spirit Level (zero CameraScreen re-renders) */}
          <SpiritLevel enabled={configLoaded && config.showLevelLine && !recording && !batterySaver} />

          {/* Tap-to-Focus Reticle */}
          {focusPoint && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.focusBox,
                {
                  left: focusPoint.x - 28,
                  top: focusPoint.y - 28,
                  opacity: focusOpacity,
                  transform: [{ scale: focusScale }],
                },
              ]}
            />
          )}

          {/* LIVE WATERMARK + MINI-MAP + COMPASS INSIDE SAFE FRAME */}
          <View
            pointerEvents="box-none"
            style={{
              position: 'absolute',
              left: insets.left,
              right: insets.right,
              top: watermarkSafeTop,
              bottom: watermarkSafeBottom,
            }}
          >
            <WatermarkOverlay
              config={config}
              telemetry={telemetry}
              onQuickEdit={handleOpenQuickEdit}
            />
          </View>

          {/* Self-Timer Countdown */}
          {countdown !== null && (
            <View pointerEvents="none" style={styles.countdownWrap}>
              <Text style={styles.countdownText}>{countdown}</Text>
            </View>
          )}

          {/* Recording indicator */}
          {recording && (
            <View style={[styles.recBadge, { top: topSafePad + 48 }]}>
              <View style={styles.recDot} />
              <Text style={styles.recText}>
                REC {formatRecordingDuration(recordSeconds)}
              </Text>
            </View>
          )}

          {/* Toast Pill (offset cleanly below REC badge so they NEVER overlap) */}
          {ghostUri && !scanMode && (
            <View style={[styles.ghostPill, { top: topSafePad + 48 }]}>
              <Pressable
                onPress={() =>
                  setGhostOpacity((prev) => (prev < 0.35 ? 0.45 : prev < 0.55 ? 0.2 : 0.28))
                }
                hitSlop={6}
              >
                <Text style={styles.ghostPillText}>
                  GHOST {Math.round(ghostOpacity * 100)}%
                </Text>
              </Pressable>
              <Pressable onPress={() => setGhostUri(null)} hitSlop={8}>
                <Ionicons name="close-circle" size={16} color={COLORS.textPrimary} />
              </Pressable>
            </View>
          )}
          {scanMode && (
            <Pressable
              onPress={() => setScanMode(false)}
              style={[styles.scanCancelBtn, { top: topSafePad + 48 }]}
            >
              <Text style={styles.scanCancelText}>CANCEL SCAN</Text>
            </Pressable>
          )}
          {toastText && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.toastPill,
                {
                  top: topSafePad + (recording ? 82 : 48),
                  opacity: toastAnim,
                  transform: [
                    {
                      translateY: toastAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [-10, 0],
                      }),
                    },
                    {
                      scale: toastAnim.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0.92, 1],
                      }),
                    },
                  ],
                },
              ]}
            >
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}
                style={styles.toastText}
              >
                {toastText}
              </Text>
            </Animated.View>
          )}

          {/* Shutter flash feedback */}
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              styles.shutterVeil,
              { opacity: shutterFlash },
            ]}
          />
        </Pressable>
      </View>

      {/* FLOATING LIQUID GLASS TOP BAR */}
      <View
        pointerEvents="box-none"
        style={[
          styles.topBarFloating,
          {
            top: topSafePad,
            left: Math.max(12, insets.left + 6),
            right: Math.max(12, insets.right + 6),
          },
        ]}
      >
        {(config.showFlashBtn || config.showTorchBtn || config.showSaverBtn) ? (
          <View style={styles.topGlassCapsule}>
            {config.showFlashBtn && (
              <Pressable onPress={cycleFlash} style={styles.topIconBtn} hitSlop={8}>
                <Ionicons
                  name={
                    flash === 'off'
                      ? 'flash-off-outline'
                      : flash === 'auto'
                        ? 'flash-outline'
                        : 'flash'
                  }
                  size={18}
                  color={flash === 'off' ? COLORS.textSecondary : COLORS.accent}
                />
                {flash === 'auto' && <Text style={styles.microCorner}>A</Text>}
              </Pressable>
            )}

            {config.showTorchBtn && (
              <Pressable
                onPress={toggleTorch}
                style={styles.topIconBtn}
                hitSlop={8}
              >
                <Ionicons
                  name={torch ? 'sunny' : 'sunny-outline'}
                  size={18}
                  color={torch ? COLORS.accent : COLORS.textSecondary}
                />
              </Pressable>
            )}

            {config.showSaverBtn && (
              <Pressable
                onPress={() => void toggleBatterySaver()}
                style={styles.topIconBtn}
                hitSlop={8}
              >
                <Ionicons
                  name="moon-outline"
                  size={16}
                  color={batterySaver ? COLORS.accent : COLORS.textSecondary}
                />
              </Pressable>
            )}
          </View>
        ) : (
          <View />
        )}

        {/* GPS Status LED Pill (removable in LAYERS) */}
        {config.showGpsPill ? (
          <GlassPressable
            onPress={() => {
              showToast('CHECKING GPS...', 1500);
              void location.refreshLocation().then((msg) => showToast(msg, 2200));
            }}
            style={styles.gpsPill}
          >
            <View style={[styles.gpsLed, { backgroundColor: gpsLedColor }]} />
            <Text
              maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}
              style={styles.gpsPillText}
            >
              {gpsLabel}
            </Text>
          </GlassPressable>
        ) : (
          <View />
        )}

        {/* QUICK EDIT + SETTINGS PILLS */}
        <View style={styles.topRightActions}>
          <GlassPressable
            onPress={() => setQuickFieldsOpen(true)}
            style={styles.topEditBtn}
            accessibilityLabel="Quick edit stamp fields"
          >
            <Ionicons name="create-outline" size={16} color={COLORS.textPrimary} />
          </GlassPressable>
          <GlassPressable
            onPress={() => setSettingsOpen(true)}
            style={styles.topSettingsPill}
            accessibilityLabel="Open settings"
          >
            <Ionicons name="options-outline" size={14} color={COLORS.accent} />
            <Text
              maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}
              style={styles.topSettingsText}
            >
              SETTINGS
            </Text>
          </GlassPressable>
        </View>
      </View>

      {/* UNIFIED APPLE LIQUID GLASS BOTTOM DOCK */}
      <View
        pointerEvents="box-none"
        style={[
          styles.bottomDeckFloating,
          {
            bottom: bottomSafePad,
            left: Math.max(12, insets.left + 6),
            right: Math.max(12, insets.right + 6),
          },
        ]}
      >
        {/* Optional Presets Bar (off by default for clean huge viewfinder; toggle in LAYERS) */}
        {config.showPresetsBar && (
          <View style={styles.presetRow}>
            {PRESETS.map((preset) => {
              const active = config.presetId === preset.id;
              return (
                <GlassPressable
                  key={preset.id}
                  onPress={() => applyPreset(preset.id)}
                  pressScale={0.91}
                  style={[styles.presetChip, active && styles.presetChipActive]}
                >
                  <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}
                    style={[
                      styles.presetText,
                      active && { color: COLORS.black },
                    ]}
                  >
                    {preset.label}
                  </Text>
                </GlassPressable>
              );
            })}
          </View>
        )}

        <View style={styles.unifiedGlassDock}>
          {/* Row 1: Single Slim Line — Zoom | Mode | Timer/Mic */}
          <View style={styles.compactControlRow}>
            {!settingsOpen && config.showZoomBar ? (
              <View style={styles.compactZoomGroup}>
                {ZOOM_STEPS.map((step) => {
                  const active = Math.abs(zoomValue - step.value) < 0.08;
                  return (
                    <Pressable
                      key={step.label}
                      onPress={() => {
                        zoomRef.current = step.value;
                        setZoomValue(step.value);
                        showToast(`ZOOM ${formatZoomLabel(step.value)}`, 900);
                      }}
                      style={[styles.zoomBtn, active && styles.zoomBtnActive]}
                    >
                      <Text
                        maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}
                        style={[styles.zoomText, active && styles.zoomTextActive]}
                      >
                        {step.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <View />
            )}

            <View style={styles.compactModePill}>
              <Pressable
                onPress={() => {
                  if (!recording) setMode('picture');
                }}
                style={[
                  styles.compactModeTab,
                  mode === 'picture' && styles.modeTabActive,
                ]}
              >
                <Text
                  maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}
                  style={[
                    styles.compactModeText,
                    mode === 'picture' && styles.modeTabTextActive,
                  ]}
                >
                  PHOTO
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setMode('video')}
                style={[
                  styles.compactModeTab,
                  mode === 'video' && styles.modeTabVideoActive,
                ]}
              >
                <Text
                  maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}
                  style={[
                    styles.compactModeText,
                    mode === 'video' && { color: COLORS.textPrimary },
                  ]}
                >
                  VIDEO
                </Text>
              </Pressable>
            </View>

            {mode === 'video' ? (
              <Pressable
                onPress={() => updateConfig({ muteVideo: !config.muteVideo })}
                style={styles.compactUtilityPill}
              >
                <Ionicons
                  name={config.muteVideo ? 'mic-off-outline' : 'mic-outline'}
                  size={13}
                  color={config.muteVideo ? COLORS.error : COLORS.textPrimary}
                />
              </Pressable>
            ) : config.showTimerBtn ? (
              <Pressable onPress={cycleTimer} style={styles.compactUtilityPill}>
                <Text
                  style={[
                    styles.zoomRatioText,
                    config.timerSeconds > 0 && { color: COLORS.accent, fontWeight: '700' },
                  ]}
                >
                  {config.timerSeconds === 0 ? 'OFF' : `${config.timerSeconds}S`}
                </Text>
              </Pressable>
            ) : (
              <View style={{ width: 38 }} />
            )}
          </View>

          {/* Row 2: Gallery | Precision Shutter | Flip */}
          <View style={styles.shutterRowCompact}>
            {config.showGalleryBtn ? (
              <GlassPressable
                onPress={() => setGalleryOpen(true)}
                style={styles.sideActionWrap}
              >
                <View style={styles.thumbBtnCompact}>
                  {lastCapture?.type === 'photo' ? (
                    <Image
                      source={{ uri: lastCapture.uri }}
                      style={styles.thumbImg}
                      fadeDuration={0}
                    />
                  ) : lastCapture?.type === 'video' ? (
                    <Ionicons name="videocam-outline" size={18} color={COLORS.accent} />
                  ) : (
                    <Ionicons name="images-outline" size={17} color={COLORS.textMuted} />
                  )}
                </View>
              </GlassPressable>
            ) : (
              <View style={styles.sideActionWrap} />
            )}

            <Animated.View style={{ transform: [{ scale: shutterPulse }] }}>
              <GlassPressable
                onPress={mode === 'picture' ? handlePhotoShutter : () => void handleVideoToggle()}
                disabled={capturing}
                pressScale={0.89}
                style={[
                  styles.shutterOuterCompact,
                  mode === 'video' && styles.shutterOuterVideo,
                ]}
              >
                {capturing ? (
                  <ActivityIndicator color={COLORS.accent} size="small" />
                ) : mode === 'picture' ? (
                  <View style={styles.shutterInnerCompact} />
                ) : (
                  <View
                    style={[
                      styles.shutterInnerVideoCompact,
                      recording && styles.shutterInnerRecording,
                    ]}
                  />
                )}
              </GlassPressable>
            </Animated.View>

            {config.showFlipBtn ? (
              <GlassPressable
                onPress={() => {
                  setFacing((f) => (f === 'back' ? 'front' : 'back'));
                  setTorch(false);
                }}
                style={styles.sideActionWrap}
              >
                <View style={styles.flipBtnCompact}>
                  <Ionicons name="camera-reverse-outline" size={20} color={COLORS.textPrimary} />
                </View>
              </GlassPressable>
            ) : (
              <View style={styles.sideActionWrap} />
            )}
          </View>
        </View>
      </View>

      {/* HIDDEN OFF-SCREEN HIGH-RES COMPOSITOR FOR WATERMARK BURN-IN */}
      {pendingComposite && (() => {
        const frameId = pendingComposite.config.signatureFrame;
        const hasFrame = frameId !== 'none';
        const frameBg = frameId === 'white' ? '#F5F5F7' : '#09090B';
        const frameInk = frameId === 'white' ? '#111113' : '#F5F5F7';
        const frameMuted = frameId === 'white' ? '#63636A' : '#98989F';
        const frameBarH = hasFrame ? Math.round(52 * pendingComposite.scaleMultiplier) : 0;
        const lookObj = PHOTO_LOOKS.find((l) => l.id === pendingComposite.config.photoLook);
        const lookColor = lookObj?.overlayColor ?? 'transparent';
        const totalLogicalH = pendingComposite.logicalH + frameBarH;
        const totalExportH =
          pendingComposite.exportPxH +
          (hasFrame ? Math.round(frameBarH * Math.max(1, PixelRatio.get())) : 0);

        return (
          <View
            pointerEvents="none"
            style={[
              styles.offscreenHost,
              {
                width: pendingComposite.logicalW,
                height: totalLogicalH,
              },
            ]}
          >
            <ViewShot
              ref={compositeRef}
              options={{
                format: 'jpg',
                quality: 1,
                result: 'tmpfile',
                width: pendingComposite.exportPxW,
                height: totalExportH,
              }}
              style={{
                width: pendingComposite.logicalW,
                height: totalLogicalH,
                backgroundColor: frameBg,
              }}
            >
              <View
                style={{
                  width: pendingComposite.logicalW,
                  height: pendingComposite.logicalH,
                  overflow: 'hidden',
                }}
              >
                <Image
                  source={{ uri: pendingComposite.rawUri }}
                  style={StyleSheet.absoluteFill}
                  resizeMode="cover"
                  fadeDuration={0}
                  onLoadEnd={() => signalCompositePart('photo')}
                />
                {lookColor !== 'transparent' && (
                  <View
                    style={[StyleSheet.absoluteFill, { backgroundColor: lookColor }]}
                  />
                )}
                {/* Final photo: stamp sits cleanly at the EXACT edge (very bottom/top) — zero wasted gap */}
                <WatermarkOverlay
                  config={pendingComposite.config}
                  telemetry={pendingComposite.telemetry}
                  scaleMultiplier={pendingComposite.scaleMultiplier}
                  forExport
                  onMapReady={() => signalCompositePart('map')}
                  onCornerLogoReady={() => signalCompositePart('logo')}
                />
              </View>

              {hasFrame && (
                <View
                  style={{
                    height: frameBarH,
                    width: '100%',
                    backgroundColor: frameBg,
                    paddingHorizontal: Math.round(16 * pendingComposite.scaleMultiplier),
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <View>
                    <Text
                      style={{
                        fontFamily: FONTS.sansMedium,
                        fontSize: 10.5 * pendingComposite.scaleMultiplier,
                        fontWeight: '700',
                        letterSpacing: 1.1 * pendingComposite.scaleMultiplier,
                        color: frameInk,
                      }}
                    >
                      {pendingComposite.config.projectName.trim() || 'GRIDPROOF'}
                    </Text>
                    <Text
                      style={{
                        fontFamily: FONTS.mono,
                        fontSize: 8.2 * pendingComposite.scaleMultiplier,
                        color: frameMuted,
                        marginTop: 2 * pendingComposite.scaleMultiplier,
                      }}
                    >
                      {formatTimestamp(pendingComposite.telemetry.now, 24, false)}
                      {pendingComposite.telemetry.address
                        ? `  ·  ${pendingComposite.telemetry.address}`
                        : ''}
                    </Text>
                  </View>
                  <Text
                    style={{
                      fontFamily: FONTS.mono,
                      fontSize: 9.5 * pendingComposite.scaleMultiplier,
                      fontWeight: '700',
                      color: COLORS.accent,
                    }}
                  >
                    {formatZoomLabel(zoomValue)} · {pendingComposite.config.aspectRatio}
                  </Text>
                </View>
              )}
            </ViewShot>
          </View>
        );
      })()}

      {/* 3-DOT QUICK FIELDS EDITOR SHEET (mounted only when open for 0 idle overhead) */}
      {quickFieldsOpen && (
        <QuickFieldsSheet
          visible={quickFieldsOpen}
          config={config}
          telemetry={telemetry}
          onChange={updateConfig}
          onRefreshGps={handleRefreshGps}
          onStartScan={handleStartScan}
          onOpenSettings={handleOpenSettingsFromQuick}
          onClose={handleCloseQuickFields}
        />
      )}

      {/* SOLID OPAQUE STAMP STUDIO SETTINGS MODAL (mounted only when open) */}
      {settingsOpen && (
        <SettingsSheet
          visible={settingsOpen}
          config={config}
          telemetry={telemetry}
          onChange={updateConfig}
          onStartScan={handleStartScan}
          onClose={handleCloseSettings}
          onReset={handleResetSettings}
        />
      )}

      {/* BATTERY SAVER VEIL (DOUBLE-TAP TO WAKE) */}
      {batterySaver && (
        <Pressable
          onPress={handleViewfinderTap}
          style={styles.saverOverlay}
        >
          <Text style={styles.saverClock}>
            {formatTimestamp(clock.now, 45, false)}
          </Text>
          <Text style={styles.saverHint}>BATTERY SAVER · DOUBLE-TAP TO WAKE</Text>
        </Pressable>
      )}

      {/* IN-APP GALLERY MODAL (mounted only when open) */}
      {galleryOpen && (
        <GalleryModal
          visible={galleryOpen}
          items={galleryItems}
          onClose={handleCloseGallery}
          onSelect={handleSelectGalleryItem}
          onDelete={deleteFromGallery}
        />
      )}

      {/* REVIEW / SAVE MODAL (mounted only when open) */}
      {previewItem && (
        <CapturePreviewModal
          item={previewItem}
          onClose={handleClosePreview}
          onSave={handleManualSave}
          onUseGhost={handleUseGhost}
          onDelete={deleteFromGallery}
          saving={savingPreview}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  centerScreen: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  permissionCard: {
    width: '100%',
    padding: 24,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.hairlineStrong,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
  },
  permissionTitle: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 1.8,
    color: COLORS.textPrimary,
    marginTop: 14,
  },
  permissionBody: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 20,
  },
  permissionBtn: {
    width: '100%',
    paddingVertical: 13,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
  },
  permissionBtnText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: COLORS.black,
  },
  topBarFloating: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 20,
  },
  topGlassCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: RADII.pill,
    ...GLASS_PILL,
  },
  bottomDeckFloating: {
    position: 'absolute',
    zIndex: 20,
  },
  unifiedGlassDock: {
    backgroundColor: 'rgba(13, 15, 22, 0.80)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.20)',
    borderTopColor: 'rgba(255, 255, 255, 0.48)',
    borderRadius: 26,
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 10,
    shadowColor: '#000',
    shadowOpacity: 0.42,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 14,
  },
  compactZoomGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
  },
  compactControlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
    marginBottom: 8,
  },
  compactZoomCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
    paddingHorizontal: 4,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    ...GLASS_PILL,
  },
  compactModePill: {
    flexDirection: 'row',
    padding: 2,
    borderRadius: RADII.pill,
    ...GLASS_PILL,
  },
  compactModeTab: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: RADII.pill,
  },
  compactModeText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: COLORS.textSecondary,
  },
  compactUtilityPill: {
    minWidth: 38,
    height: 30,
    paddingHorizontal: 8,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
    ...GLASS_PILL,
  },
  shutterRowCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
  },
  thumbBtnCompact: {
    width: 44,
    height: 44,
    borderRadius: 10,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    ...GLASS_PILL,
  },
  flipBtnCompact: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    ...GLASS_PILL,
  },
  shutterOuterCompact: {
    width: 66,
    height: 66,
    borderRadius: 33,
    borderWidth: 3,
    borderColor: COLORS.textPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  shutterInnerCompact: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: COLORS.textPrimary,
  },
  shutterInnerVideoCompact: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: COLORS.rec,
  },
  zoomBarInline: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 4,
    marginBottom: 8,
    borderRadius: RADII.pill,
    ...GLASS_PILL,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 10,
    backgroundColor: COLORS.bg,
    zIndex: 10,
  },
  topGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  topIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  microCorner: {
    position: 'absolute',
    right: 4,
    bottom: 5,
    fontSize: 8,
    fontWeight: '700',
    color: COLORS.accent,
  },
  gpsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    ...GLASS_PILL,
  },
  gpsLed: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  gpsPillText: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.5,
    color: COLORS.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  viewfinderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.bg,
  },
  viewfinderFrame: {
    overflow: 'hidden',
    backgroundColor: '#0A0A0C',
    position: 'relative',
  },
  gridLineV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  gridLineH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  recBadge: {
    position: 'absolute',
    top: 12,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(0,0,0,0.72)',
    borderWidth: 1,
    borderColor: 'rgba(229,57,53,0.5)',
  },
  recDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: COLORS.rec,
  },
  recText: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  toastPill: {
    position: 'absolute',
    top: 14,
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(12,12,14,0.86)',
    borderWidth: 1,
    borderColor: COLORS.hairlineStrong,
  },
  toastText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.accent,
  },
  shutterVeil: {
    backgroundColor: COLORS.white,
  },
  zoomBarFloating: {
    position: 'absolute',
    bottom: 8,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    ...GLASS_PILL,
  },
  zoomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
  },
  zoomBtn: {
    minWidth: 28,
    paddingHorizontal: 5,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  zoomBtnActive: {
    ...GLASS_PILL,
  },
  zoomText: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    color: COLORS.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  zoomTextActive: {
    color: COLORS.accent,
    fontWeight: '700',
  },
  zoomRatioBadge: {
    marginLeft: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.hairline,
  },
  zoomRatioText: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    color: COLORS.textSecondary,
  },
  bottomDeck: {
    paddingTop: 8,
    paddingBottom: 20,
    paddingHorizontal: 18,
    backgroundColor: COLORS.bg,
  },
  topRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  topEditBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    ...GLASS_PILL,
  },
  topSettingsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 34,
    paddingHorizontal: 11,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.accentDim,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
    borderTopColor: 'rgba(255, 224, 150, 0.65)',
  },
  topSettingsText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: COLORS.accent,
  },
  modeSwitchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 6,
  },
  modePill: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: RADII.pill,
    ...GLASS_PILL,
  },
  modeTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  modeTabActive: {
    backgroundColor: COLORS.accent,
  },
  modeTabVideoActive: {
    backgroundColor: COLORS.rec,
  },
  modeTabText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.textSecondary,
  },
  modeTabTextActive: {
    color: COLORS.black,
  },
  micPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.hairlineStrong,
  },
  micText: {
    fontFamily: FONTS.mono,
    fontSize: 9.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  sideActionWrap: {
    alignItems: 'center',
    width: 72,
  },
  sideActionLabel: {
    fontFamily: FONTS.sansMedium,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.7,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  presetRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 8,
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(13, 16, 22, 0.90)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
  },
  presetChipActive: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  presetText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: COLORS.textPrimary,
  },
  presetTextActive: {
    color: COLORS.accent,
  },
  shutterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  thumbBtn: {
    width: 48,
    height: 48,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: COLORS.hairlineStrong,
    backgroundColor: COLORS.surface,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  shutterOuter: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 3,
    borderColor: COLORS.textPrimary,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  shutterOuterVideo: {
    borderColor: 'rgba(255,255,255,0.6)',
  },
  shutterInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: COLORS.textPrimary,
  },
  shutterInnerVideo: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.rec,
  },
  shutterInnerRecording: {
    width: 26,
    height: 26,
    borderRadius: 5,
  },
  settingsBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    ...GLASS_PILL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 24,
  },
  modeBtn: {
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  modeText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: COLORS.textMuted,
  },
  modeTextActive: {
    color: COLORS.accent,
  },
  offscreenHost: {
    position: 'absolute',
    left: -9999,
    top: 0,
    opacity: 1,
  },
  saverOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(0,0,0,0.97)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
  },
  saverClock: {
    fontFamily: FONTS.mono,
    fontSize: 38,
    fontWeight: '300',
    color: 'rgba(255,255,255,0.28)',
    fontVariant: ['tabular-nums'],
    letterSpacing: 2,
  },
  saverHint: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10,
    letterSpacing: 1.6,
    color: 'rgba(255,255,255,0.18)',
    marginTop: 12,
  },
  focusBox: {
    position: 'absolute',
    width: 56,
    height: 56,
    borderWidth: 1.5,
    borderColor: COLORS.accent,
    borderRadius: 4,
  },
  countdownWrap: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.22)',
  },
  countdownText: {
    fontFamily: FONTS.mono,
    fontSize: 82,
    fontWeight: '300',
    color: COLORS.textPrimary,
    fontVariant: ['tabular-nums'],
  },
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
    opacity: 0.9,
  },
  scanOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.34)',
  },
  scanBox: {
    width: 210,
    height: 210,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: COLORS.accent,
    backgroundColor: 'transparent',
  },
  scanHint: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: COLORS.textPrimary,
    marginTop: 14,
    backgroundColor: 'rgba(0,0,0,0.68)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    overflow: 'hidden',
  },
  scanCancelBtn: {
    position: 'absolute',
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(239,68,68,0.88)',
    zIndex: 30,
  },
  scanCancelText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.white,
  },
  ghostPill: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    ...GLASS_PILL,
    zIndex: 30,
  },
  ghostPillText: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.accent,
  },
});
