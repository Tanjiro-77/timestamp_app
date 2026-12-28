import React from 'react';
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text as RNText,
  type TextProps,
  View,
  type ViewStyle,
} from 'react-native';

/** Locks stamp typography so box size & wrapping stay identical on every phone. */
const Text: React.FC<TextProps> = (props) => <RNText allowFontScaling={false} {...props} />;
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONT_SCALE_MAP, FONTS, LOGO_SIZE_MAP } from '../theme/tokens';
import {
  BG_COLORS,
  DEFAULT_ROW_ORDER,
  type CornerPreset,
  type FontFamilyId,
  type LetterSpacingId,
  type MarginPreset,
  type StampRowId,
  type TelemetrySnapshot,
  type WatermarkConfig,
} from '../types/watermark';
import { formatWeather } from '../hooks/useWeather';
import {
  computeVerifyCode,
  formatAltitude,
  formatCoordinates,
  formatHeading,
  formatSimpleDateTime,
  formatSpeed,
} from '../utils/formats';
import { getLuminance, hexToRgbCsv, isLightColor } from '../utils/color';
import { POWERGRID_BANNER, POWERGRID_EMBLEM } from '../utils/logos';
import { CompassDial } from './CompassDial';
import { MiniMapOverlay } from './MiniMapOverlay';

interface WatermarkOverlayProps {
  config: WatermarkConfig;
  telemetry: TelemetrySnapshot;
  forExport?: boolean;
  scaleMultiplier?: number;
  onMapReady?: () => void;
  onCornerLogoReady?: () => void;
  onQuickEdit?: () => void;
}

function resolveFontFamily(id: FontFamilyId): string {
  switch (id) {
    case 'serif':
      return Platform.select({ ios: 'Georgia', android: 'serif', default: 'serif' });
    case 'condensed':
      return Platform.select({
        ios: 'AvenirNextCondensed-Medium',
        android: 'sans-serif-condensed',
        default: 'sans-serif',
      });
    case 'sans':
      return FONTS.sansMedium;
    case 'mono':
    default:
      return FONTS.mono;
  }
}

function resolveLetterSpacing(id: LetterSpacingId): number {
  if (id === 'tight') return -0.3;
  if (id === 'wide') return 1.2;
  return 0.25;
}

function resolveMargin(preset: MarginPreset): number {
  if (preset === 'compact') return 8;
  if (preset === 'spacious') return 22;
  return 13;
}

function resolveCornerRadius(preset: CornerPreset): number {
  if (preset === 'sharp') return 0;
  if (preset === 'round') return 12;
  return 6;
}

export const WatermarkOverlay: React.FC<WatermarkOverlayProps> = React.memo(({
  config,
  telemetry,
  forExport = false,
  scaleMultiplier = 1,
  onMapReady,
  onCornerLogoReady,
  onQuickEdit,
}) => {
  const showQuickEdit = !forExport && Boolean(onQuickEdit);
  const scale = (config.fontScaleCustom ?? FONT_SCALE_MAP[config.fontScale] ?? 1) * scaleMultiplier;
  const logoSize = (LOGO_SIZE_MAP[config.logoSize] ?? 36) * scaleMultiplier;
  const primaryFont = resolveFontFamily(config.fontFamily);
  const weight: '400' | '700' = config.fontWeight === 'bold' ? '700' : '400';
  const letterSp =
    (config.letterSpacingPx !== null && config.letterSpacingPx !== undefined
      ? config.letterSpacingPx
      : resolveLetterSpacing(config.letterSpacing)) * scale;
  const cornerRadius =
    (config.cornerRadiusPx !== null && config.cornerRadiusPx !== undefined
      ? config.cornerRadiusPx
      : resolveCornerRadius(config.cornerPreset)) * scaleMultiplier;
  const rowGap =
    (config.lineGapPx !== null && config.lineGapPx !== undefined
      ? config.lineGapPx
      : 2) * scaleMultiplier;
  const accentBarW =
    (config.accentBarWidthPx !== null && config.accentBarWidthPx !== undefined
      ? config.accentBarWidthPx
      : 2.5) * scaleMultiplier;

  const ink = config.textColor || '#F5F5F7';
  const inkLum = getLuminance(ink);
  // Only genuinely dark ink (black / charcoal) gets a subtle light halo;
  // ALL vibrant colors (red, blue, green, orange, cyan, purple, pink, yellow, white)
  // get a crisp dark drop shadow so colors NEVER look chalky, milky, or washed out!
  const needsLightShadow = inkLum < 0.08;
  // Derive exact RGB for lines/borders while keeping ALL text at 100% vivid chosen color.
  const inkRgbCsv = hexToRgbCsv(ink);
  const mutedInk = ink;
  const dividerColor =
    config.dividerColorHex && config.dividerColorHex.trim().length > 0
      ? config.dividerColorHex
      : `rgba(${inkRgbCsv}, 0.32)`;
  const dividerH = Math.max(
    0.5,
    (config.dividerWidthPx !== null && config.dividerWidthPx !== undefined
      ? config.dividerWidthPx
      : 0.75) * scaleMultiplier
  );
  const dtMult =
    config.dateTimeScale !== null && config.dateTimeScale !== undefined
      ? config.dateTimeScale
      : 1;
  const applyCase = (s: string) =>
    config.textCase === 'upper' ? s.toUpperCase() : s;

  const rawSimpleTime = config.showDateTime
    ? formatSimpleDateTime(telemetry.now, {
        showDate: config.showDate ?? true,
        showTime: config.showTime ?? true,
        showSeconds: config.showSeconds ?? false,
        dateStyle: config.dateStyle ?? 'dmy_mon',
        clock12h: config.clock12h ?? true,
        prefix: config.datePrefix,
        suffix: config.dateSuffix,
      })
    : '';
  const timeString = rawSimpleTime.length > 0 ? rawSimpleTime : null;

  const coordString = config.showCoordinates
    ? config.customCoordinates.trim().length > 0
      ? config.customCoordinates.trim()
      : formatCoordinates(
          telemetry.latitude,
          telemetry.longitude,
          config.coordFormat,
          config.coordDecimals,
          config.showCoordLabels
        )
    : null;

  const addressString = config.showAddress
    ? config.customAddress.trim().length > 0
      ? config.customAddress.trim()
      : telemetry.address
    : null;
  const altitudeString = config.showAltitude
    ? formatAltitude(telemetry.altitude, config.altitudeUnit)
    : null;
  const speedString = config.showSpeed
    ? formatSpeed(telemetry.speedMs, config.speedUnit)
    : null;
  const headingString = config.showCompass ? formatHeading(telemetry.headingDeg) : null;
  const accuracyString =
    config.showAccuracy && telemetry.accuracy !== null
      ? `±${Math.round(telemetry.accuracy)}m`
      : null;

  const metaChips: string[] = [];
  if (headingString) metaChips.push(headingString);
  if (altitudeString) metaChips.push(`ALT ${altitudeString}`);
  if (speedString) metaChips.push(speedString);
  if (accuracyString) metaChips.push(accuracyString);
  if (config.showWeather) {
    const w = formatWeather(telemetry.weatherTempC, telemetry.weatherLabel, config.weatherUnit);
    if (w) metaChips.push(w);
  }
  if (config.showVerifyCode) {
    metaChips.push(
      computeVerifyCode(
        telemetry.now,
        telemetry.latitude,
        telemetry.longitude,
        telemetry.sequenceNumber
      )
    );
  }

  const hasProject = config.showProjectName && config.projectName.trim().length > 0;
  const hasInspector = config.showInspector && config.inspectorName.trim().length > 0;
  const hasAsset = config.showAssetTag && config.assetTag.trim().length > 0;
  const hasPtw = config.showPtwNumber && config.ptwNumber.trim().length > 0;
  const hasReading = config.showReadings && config.readingValue.trim().length > 0;
  const hasPhase = config.photoPhase !== 'none';
  const hasNote = config.showNoteLabel && config.noteLabel.trim().length > 0;
  const hasSeq = config.showSequenceNumber;
  const seqPrefix = config.sequencePrefix ?? '#';
  const seqLabel = `${seqPrefix}${String(telemetry.sequenceNumber).padStart(4, '0')}`;
  const hasCustom = config.showCustomText && config.customText.trim().length > 0;
  const hasExtraFooter =
    config.showExtraFooter && config.extraFooterText.trim().length > 0;
  const hasDefect = config.defectStatus !== 'none';
  const defectMeta =
    config.defectStatus === 'ok'
      ? { label: 'OK', bg: 'rgba(34,197,94,0.22)', border: '#22C55E', text: '#4ADE80' }
      : config.defectStatus === 'minor'
        ? { label: 'CAT-III', bg: 'rgba(59,130,246,0.22)', border: '#3B82F6', text: '#93C5FD' }
        : config.defectStatus === 'major'
          ? { label: 'CAT-II', bg: 'rgba(245,165,36,0.24)', border: '#F5A524', text: '#FBBF24' }
          : config.defectStatus === 'critical'
            ? { label: 'CAT-I', bg: 'rgba(239,68,68,0.26)', border: '#EF4444', text: '#F87171' }
            : null;
  const tamperWarning =
    config.showTamperBadge && telemetry.locationMocked
      ? 'MOCK GPS'
      : config.showTamperBadge && telemetry.clockDriftSec > 120
        ? 'CLOCK DRIFT'
        : null;
  const showAcquiringPlaceholder =
    !forExport &&
    (config.showCoordinates || config.showAddress) &&
    !coordString &&
    !addressString &&
    telemetry.locationStatus === 'acquiring';

  const hasTextContent =
    Boolean(timeString) ||
    Boolean(coordString) ||
    Boolean(addressString) ||
    metaChips.length > 0 ||
    hasProject ||
    hasInspector ||
    hasAsset ||
    hasPtw ||
    hasReading ||
    hasPhase ||
    hasNote ||
    hasSeq ||
    hasCustom ||
    hasExtraFooter ||
    Boolean(config.logoUri) ||
    showAcquiringPlaceholder;

  const isRightPos =
    config.position === 'top-right' || config.position === 'bottom-right';
  const isCenterPos =
    config.position === 'top-center' ||
    config.position === 'center' ||
    config.position === 'bottom-center';

  const effectiveAlign: 'left' | 'center' | 'right' =
    config.textAlign === 'auto'
      ? isRightPos
        ? 'right'
        : isCenterPos
          ? 'center'
          : 'left'
      : config.textAlign;

  const alignItems =
    effectiveAlign === 'right'
      ? 'flex-end'
      : effectiveAlign === 'center'
        ? 'center'
        : 'flex-start';

  const containerAlignStyle = getAnchorStyle(
    config.position,
    config.marginPreset,
    scaleMultiplier,
    config.marginPx
  );

  const effectiveBgHex =
    config.bgColorHex && config.bgColorHex.trim().length > 0
      ? config.bgColorHex
      : null;
  const bgRgb = effectiveBgHex
    ? hexToRgbCsv(effectiveBgHex)
    : BG_COLORS[config.bgColor]?.rgb ?? BG_COLORS.black.rgb;
  const isLightBg = effectiveBgHex
    ? isLightColor(effectiveBgHex)
    : config.bgColor === 'white';
  const accent = config.accentColor || COLORS.accent;
  // Optional header/label color override; null = follows All Text Color cleanly
  const tagInk =
    config.tagColorHex && config.tagColorHex.trim().length > 0
      ? config.tagColorHex
      : ink;
  const usePlate = config.plateStyle !== 'none' && config.bgOpacity > 0;
  const plateBg = usePlate ? `rgba(${bgRgb}, ${config.bgOpacity})` : 'transparent';

  const customBorderColor =
    config.borderColorHex && config.borderColorHex.trim().length > 0
      ? config.borderColorHex
      : null;
  const customBorderW =
    config.borderWidthPx !== null && config.borderWidthPx !== undefined
      ? config.borderWidthPx
      : null;

  const plateBorder =
    config.borderStyle === 'none' && (customBorderW === null || customBorderW <= 0)
      ? {}
      : customBorderW !== null && customBorderW <= 0
        ? {}
        : customBorderColor !== null || customBorderW !== null
          ? {
              borderWidth: Math.max(0.5, (customBorderW ?? 1.2) * scaleMultiplier),
              borderColor:
                customBorderColor ??
                (config.borderStyle === 'accent'
                  ? accent
                  : config.borderStyle === 'solid'
                    ? isLightBg
                      ? 'rgba(0,0,0,0.45)'
                      : 'rgba(255,255,255,0.62)'
                    : isLightBg
                      ? 'rgba(0,0,0,0.22)'
                      : 'rgba(255,255,255,0.26)'),
            }
          : config.borderStyle === 'accent'
            ? {
                borderWidth: Math.max(1, 1.2 * scaleMultiplier),
                borderColor: accent,
              }
            : config.borderStyle === 'solid'
              ? {
                  borderWidth: Math.max(1, 1.2 * scaleMultiplier),
                  borderColor: isLightBg
                    ? 'rgba(0,0,0,0.45)'
                    : 'rgba(255,255,255,0.62)',
                }
              : usePlate
                ? {
                    borderWidth: Math.max(0.75, 0.9 * scaleMultiplier),
                    borderColor: isLightBg
                      ? 'rgba(0,0,0,0.16)'
                      : 'rgba(255,255,255,0.18)',
                  }
                : {};

  const shadowAlpha = Math.max(0, Math.min(1, config.textShadowStrength ?? 0.88));
  const shadowStyle = config.textShadow && shadowAlpha > 0
    ? {
        textShadowColor: needsLightShadow
          ? `rgba(255, 255, 255, ${(shadowAlpha * 0.55).toFixed(2)})`
          : `rgba(0, 0, 0, ${(shadowAlpha * (usePlate && !isLightBg ? 0.48 : 0.85)).toFixed(2)})`,
        textShadowOffset: { width: 0, height: 1 * scaleMultiplier },
        textShadowRadius: (usePlate ? 2.2 : 3.2) * scaleMultiplier,
      }
    : {};

  const hasCustomPad =
    config.boxPaddingPx !== null && config.boxPaddingPx !== undefined;
  const padHBase = hasCustomPad
    ? config.boxPaddingPx!
    : config.boxPadding === 'compact'
      ? 7
      : config.boxPadding === 'spacious'
        ? 16
        : 11;
  const padVBase = hasCustomPad
    ? Math.max(0, Math.round(config.boxPaddingPx! * 0.78))
    : config.boxPadding === 'compact'
      ? 5
      : config.boxPadding === 'spacious'
        ? 13
        : 9;
  const padH = usePlate ? padHBase * scaleMultiplier : 0;
  const padV = usePlate ? padVBase * scaleMultiplier : 0;
  const hasCustomWidth =
    config.boxWidthPct !== null && config.boxWidthPct !== undefined;
  const maxBoxWidth: number | `${number}%` = hasCustomWidth
    ? `${Math.max(40, Math.min(100, Math.round(config.boxWidthPct!)))}%`
    : config.boxWidth === 'narrow'
      ? 215 * scaleMultiplier
      : config.boxWidth === 'wide'
        ? 338 * scaleMultiplier
        : config.boxWidth === 'full'
          ? '100%'
          : 278 * scaleMultiplier;
  const showPills = config.showBadgePills ?? true;
  const showNet = (config.showNetBadge ?? true) && telemetry.networkSynced && config.template !== 'classic';
  const showDividerLine = config.showDivider ?? true;

  const renderIndependentOverlays = () => {
    const cornerInset = 12 * scaleMultiplier;
    const cornerPosStyle: ViewStyle =
      config.cornerLogoPosition === 'top-left'
        ? { top: cornerInset, left: cornerInset }
        : config.cornerLogoPosition === 'bottom-left'
          ? { bottom: cornerInset, left: cornerInset }
          : config.cornerLogoPosition === 'bottom-right'
            ? { bottom: cornerInset, right: cornerInset }
            : { top: cornerInset, right: cornerInset };

    const isBanner = config.cornerLogoSource === 'banner';
    const isCustom = config.cornerLogoSource === 'custom' && Boolean(config.logoUri);
    const baseLogoH = isBanner
      ? config.cornerLogoSize === 'sm'
        ? 24
        : config.cornerLogoSize === 'lg'
          ? 42
          : 32
      : config.cornerLogoSize === 'sm'
        ? 36
        : config.cornerLogoSize === 'lg'
          ? 60
          : 46;
    const logoH = baseLogoH * scaleMultiplier;
    const logoW = isBanner
      ? baseLogoH * (238 / 73) * scaleMultiplier
      : isCustom
        ? baseLogoH * 1.15 * scaleMultiplier
        : baseLogoH * (99 / 124) * scaleMultiplier;

    const cornerSource =
      config.cornerLogoSource === 'banner'
        ? POWERGRID_BANNER
        : config.cornerLogoSource === 'custom' && config.logoUri
          ? { uri: config.logoUri }
          : POWERGRID_EMBLEM;

    return (
      <>
        <MiniMapOverlay
          visible={config.showMiniMap}
          latitude={telemetry.latitude}
          longitude={telemetry.longitude}
          zoom={config.mapZoom}
          size={config.mapSize}
          opacity={config.mapOpacity}
          position={config.mapPosition}
          mapStyle={config.mapStyle}
          scaleMultiplier={scaleMultiplier}
          forExport={forExport}
          textColor={ink}
          accentColor={accent}
          onTilesReady={onMapReady}
        />
        <CompassDial
          visible={config.showCompassDial}
          headingDeg={telemetry.headingDeg}
          size={config.compassSize}
          position={config.compassPosition}
          scaleMultiplier={scaleMultiplier}
          forExport={forExport}
          textColor={ink}
          accentColor={accent}
        />
        {config.showCornerLogo && (
          <View
            pointerEvents="none"
            style={[
              styles.cornerLogoPlate,
              cornerPosStyle,
              { opacity: config.cornerLogoOpacity },
            ]}
          >
            <Image
              source={cornerSource}
              style={{ width: logoW, height: logoH }}
              resizeMode="contain"
              fadeDuration={0}
              onLoadEnd={onCornerLogoReady}
            />
          </View>
        )}
      </>
    );
  };

  if (!config.showWatermarkCard || !hasTextContent) {
    return (
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {renderIndependentOverlays()}
      </View>
    );
  }

  // TEMPLATE: Full-width Technical Telemetry Bar
  if (config.template === 'technical') {
    const isTop = config.position.startsWith('top');
    return (
      <View pointerEvents={showQuickEdit ? 'box-none' : 'none'} style={StyleSheet.absoluteFill}>
        {renderIndependentOverlays()}
        <View
          pointerEvents={showQuickEdit ? 'box-none' : 'none'}
          style={[
            styles.technicalWrapper,
            isTop ? styles.technicalTop : styles.technicalBottom,
            { opacity: config.opacity },
          ]}
        >
          <View
            pointerEvents={showQuickEdit ? 'box-none' : 'none'}
            style={[
              styles.technicalBar,
              {
                backgroundColor: usePlate ? plateBg : 'transparent',
                borderTopWidth:
                  usePlate && !isTop ? Math.max(0.75, 0.75 * scaleMultiplier) : 0,
                borderBottomWidth:
                  usePlate && isTop ? Math.max(0.75, 0.75 * scaleMultiplier) : 0,
                borderColor: isLightBg
                  ? 'rgba(0,0,0,0.16)'
                  : 'rgba(255,255,255,0.18)',
                paddingHorizontal: (usePlate ? padHBase + 3 : 10) * scaleMultiplier,
                paddingVertical: (usePlate ? padVBase + 1 : 6) * scaleMultiplier,
              },
              config.borderStyle === 'accent'
                ? { borderColor: accent, borderTopWidth: !isTop ? 1.5 * scaleMultiplier : 0, borderBottomWidth: isTop ? 1.5 * scaleMultiplier : 0 }
                : config.borderStyle === 'solid'
                  ? { borderColor: isLightBg ? 'rgba(0,0,0,0.5)' : 'rgba(255,255,255,0.6)', borderTopWidth: !isTop ? 1.2 * scaleMultiplier : 0, borderBottomWidth: isTop ? 1.2 * scaleMultiplier : 0 }
                  : null,
            ]}
          >
            {showQuickEdit && (
              <Pressable
                onPress={onQuickEdit}
                hitSlop={10}
                accessibilityLabel="Edit stamp fields"
                style={styles.quickEditDots}
              >
                <Ionicons name="ellipsis-vertical" size={14} color={COLORS.accent} />
              </Pressable>
            )}
            {config.showAccentBar && (
              <View
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  bottom: 0,
                  width: Math.max(1, accentBarW),
                  backgroundColor: accent,
                }}
              />
            )}
            <View style={styles.technicalRow}>
              <View style={styles.technicalLeft}>
                <View style={styles.inlineHeader}>
                  {config.logoUri ? (
                    <Image
                      source={{ uri: config.logoUri }}
                      style={{
                        width: logoSize * 0.78,
                        height: logoSize * 0.78,
                        marginRight: 8 * scaleMultiplier,
                        borderRadius: 3 * scaleMultiplier,
                        opacity: config.logoOpacity,
                      }}
                      resizeMode="contain"
                    />
                  ) : null}
                  <View>
                    {(hasNote || hasSeq) && (
                      <Text
                        style={[
                          styles.microLabel,
                          shadowStyle,
                          {
                            color: tagInk,
                            fontSize: 8.5 * scale,
                            letterSpacing: 1.2 * scale,
                            marginBottom: 2 * scaleMultiplier,
                          },
                        ]}
                      >
                        {hasNote ? config.noteLabel.trim().toUpperCase() : ''}
                        {hasNote && hasSeq ? '  ·  ' : ''}
                        {hasSeq ? seqLabel : ''}
                        {(config.showNetBadge ?? true) && telemetry.networkSynced ? '  ·  NET' : ''}
                      </Text>
                    )}
                    {hasProject && (
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.projectText,
                          shadowStyle,
                          {
                            color: ink,
                            fontSize: 10.5 * scale,
                            marginBottom: 1 * scaleMultiplier,
                          },
                        ]}
                      >
                        {applyCase(config.projectName.trim())}
                      </Text>
                    )}
                    {(hasAsset || hasInspector) && (
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.monoMeta,
                          shadowStyle,
                          {
                            color: tagInk,
                            fontSize: 9.2 * scale,
                            fontWeight: '700',
                            marginBottom: 1.5 * scaleMultiplier,
                          },
                        ]}
                      >
                        {[
                          hasAsset
                            ? `${(config.assetPrefix || 'ASSET').trim()} ${config.assetTag.trim()}`
                            : null,
                          hasInspector
                            ? `${(config.inspectorPrefix || 'EMP').trim()} ${config.inspectorName.trim()}`
                            : null,
                        ]
                          .filter(Boolean)
                          .join('  ·  ')}
                      </Text>
                    )}
                    {timeString && (
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.78}
                        style={[
                          styles.monoTime,
                          shadowStyle,
                          {
                            fontFamily: primaryFont,
                            fontWeight: weight,
                            letterSpacing: letterSp,
                            color: ink,
                            fontSize: 13.2 * scale,
                            lineHeight: 16 * scale,
                          },
                        ]}
                      >
                        {timeString}
                      </Text>
                    )}
                    {hasCustom && (
                      <Text
                        numberOfLines={2}
                        style={[
                          styles.customText,
                          shadowStyle,
                          {
                            color: mutedInk,
                            fontSize: 9.8 * scale,
                            marginTop: 2 * scaleMultiplier,
                          },
                        ]}
                      >
                        {applyCase(config.customText.trim())}
                      </Text>
                    )}
                  </View>
                </View>
              </View>

              <View
                pointerEvents="none"
                style={[styles.technicalRight, showQuickEdit && { paddingRight: 26 }]}
              >
                {addressString && (
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.addressText,
                      shadowStyle,
                      {
                        color: ink,
                        fontSize: 10 * scale,
                        textAlign: 'right',
                        maxWidth: 165 * scaleMultiplier,
                      },
                    ]}
                  >
                    {addressString}
                  </Text>
                )}
                {coordString && (
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                    style={[
                      styles.monoMeta,
                      shadowStyle,
                      {
                        color: mutedInk,
                        fontSize: 9.1 * scale,
                        textAlign: 'right',
                        marginTop: 1.5 * scaleMultiplier,
                      },
                    ]}
                  >
                    {coordString}
                  </Text>
                )}
                {metaChips.length > 0 && (
                  <Text
                    numberOfLines={2}
                    style={[
                      styles.monoMeta,
                      shadowStyle,
                      {
                        color: mutedInk,
                        fontSize: 8.6 * scale,
                        textAlign: 'right',
                        marginTop: 1.5 * scaleMultiplier,
                      },
                    ]}
                  >
                    {metaChips.join(' · ')}
                  </Text>
                )}
                {showAcquiringPlaceholder && (
                  <Text
                    style={[
                      styles.monoMeta,
                      shadowStyle,
                      {
                        color: tagInk,
                        fontSize: 9 * scale,
                        textAlign: 'right',
                      },
                    ]}
                  >
                    GPS ACQUIRING...
                  </Text>
                )}
              </View>
            </View>
          </View>
        </View>
      </View>
    );
  }

  // TEMPLATES: 'card' | 'minimal' | 'classic'
  const isCard = config.template === 'card';
  const isClassic = config.template === 'classic';
  const barSide = config.accentBarSide ?? 'auto';
  const showLeftAccent =
    config.showAccentBar &&
    (barSide === 'left' || (barSide === 'auto' && effectiveAlign !== 'right')) &&
    (isCard || usePlate);
  const showRightAccent =
    config.showAccentBar &&
    (barSide === 'right' || (barSide === 'auto' && effectiveAlign === 'right')) &&
    (isCard || usePlate);
  const showTopAccent = config.showAccentBar && barSide === 'top';
  const showBottomAccent = config.showAccentBar && barSide === 'bottom';

  return (
    <View pointerEvents={showQuickEdit ? 'box-none' : 'none'} style={StyleSheet.absoluteFill}>
      {renderIndependentOverlays()}
      <View
        pointerEvents={showQuickEdit ? 'box-none' : 'none'}
        style={[containerAlignStyle, { opacity: config.opacity }]}
      >
        <View
          pointerEvents={showQuickEdit ? 'box-none' : 'none'}
          style={[
            styles.stampBox,
            {
              backgroundColor: plateBg,
              paddingHorizontal: padH,
              paddingVertical: padV,
              borderRadius: cornerRadius,
              alignItems,
              gap: rowGap > 0 ? rowGap : undefined,
              width: hasCustomWidth
                ? maxBoxWidth
                : config.boxWidth === 'full'
                  ? '100%'
                  : undefined,
              maxWidth: maxBoxWidth,
              borderLeftWidth: showLeftAccent ? Math.max(1, accentBarW) : undefined,
              borderLeftColor: showLeftAccent ? accent : undefined,
              borderRightWidth: showRightAccent ? Math.max(1, accentBarW) : undefined,
              borderRightColor: showRightAccent ? accent : undefined,
              borderTopWidth: showTopAccent ? Math.max(1, accentBarW) : undefined,
              borderTopColor: showTopAccent ? accent : undefined,
              borderBottomWidth: showBottomAccent ? Math.max(1, accentBarW) : undefined,
              borderBottomColor: showBottomAccent ? accent : undefined,
            },
            plateBorder,
          ]}
        >
          {showQuickEdit && (
            <Pressable
              onPress={onQuickEdit}
              hitSlop={10}
              accessibilityLabel="Edit stamp fields"
              style={styles.quickEditDots}
            >
              <Ionicons name="ellipsis-vertical" size={14} color={COLORS.accent} />
            </Pressable>
          )}
          {(() => {
            const orderedRows: StampRowId[] =
              Array.isArray(config.rowOrder) && config.rowOrder.length > 0
                ? config.rowOrder
                : [...DEFAULT_ROW_ORDER];

            const renderRow = (rowId: StampRowId): React.ReactNode => {
              switch (rowId) {
                case 'header':
                  if (!config.logoUri && !hasNote && !hasSeq && !hasDefect && !tamperWarning) {
                    return null;
                  }
                  return (
                    <View
                      key="header"
                      style={[
                        styles.topMetaRow,
                        {
                          justifyContent:
                            effectiveAlign === 'right'
                              ? 'flex-end'
                              : effectiveAlign === 'center'
                                ? 'center'
                                : 'flex-start',
                          marginBottom: 4 * scaleMultiplier,
                          paddingRight: showQuickEdit ? 26 : 0,
                        },
                      ]}
                    >
                      {config.logoUri && effectiveAlign !== 'right' && (
                        <Image
                          source={{ uri: config.logoUri }}
                          style={{
                            width: logoSize,
                            height: logoSize,
                            marginRight: 8 * scaleMultiplier,
                            borderRadius: 4 * scaleMultiplier,
                            opacity: config.logoOpacity,
                          }}
                          resizeMode="contain"
                        />
                      )}
                      {(hasNote || hasSeq || hasDefect || tamperWarning) && (
                        <View style={styles.noteRow}>
                          {hasNote && !isClassic && (
                            <Text
                              style={[
                                styles.microLabel,
                                shadowStyle,
                                {
                                  color: tagInk,
                                  fontSize: 9.6 * scale,
                                  letterSpacing: 1.3 * scale,
                                },
                              ]}
                            >
                              {config.noteLabel.trim().toUpperCase()}
                            </Text>
                          )}
                          {hasSeq && (
                            <View
                              style={
                                showPills
                                  ? {
                                      marginLeft: hasNote && !isClassic ? 6 * scaleMultiplier : 0,
                                      paddingHorizontal: 5 * scaleMultiplier,
                                      paddingVertical: 1 * scaleMultiplier,
                                      borderRadius: 3 * scaleMultiplier,
                                      backgroundColor: `rgba(${inkRgbCsv}, 0.14)`,
                                      borderWidth: Math.max(0.5, 0.7 * scaleMultiplier),
                                      borderColor: `rgba(${inkRgbCsv}, 0.36)`,
                                    }
                                  : {
                                      marginLeft: hasNote && !isClassic ? 6 * scaleMultiplier : 0,
                                    }
                              }
                            >
                              <Text
                                style={[
                                  styles.seqText,
                                  shadowStyle,
                                  {
                                    fontSize: 9.2 * scale,
                                    fontWeight: '700',
                                    color: ink,
                                  },
                                ]}
                              >
                                {seqLabel}
                              </Text>
                            </View>
                          )}
                          {hasDefect && defectMeta && (
                            <View
                              style={
                                showPills
                                  ? {
                                      marginLeft: 6 * scaleMultiplier,
                                      paddingHorizontal: 5 * scaleMultiplier,
                                      paddingVertical: 1 * scaleMultiplier,
                                      borderRadius: 3 * scaleMultiplier,
                                      backgroundColor: defectMeta.bg,
                                      borderWidth: Math.max(0.5, 0.75 * scaleMultiplier),
                                      borderColor: defectMeta.border,
                                    }
                                  : { marginLeft: 6 * scaleMultiplier }
                              }
                            >
                              <Text
                                style={[
                                  shadowStyle,
                                  {
                                    fontFamily: FONTS.mono,
                                    fontSize: 7.4 * scale,
                                    fontWeight: '700',
                                    color: ink,
                                    letterSpacing: 0.6 * scale,
                                  },
                                ]}
                              >
                                {defectMeta.label}
                              </Text>
                            </View>
                          )}
                          {tamperWarning && (
                            <View
                              style={
                                showPills
                                  ? {
                                      marginLeft: 6 * scaleMultiplier,
                                      paddingHorizontal: 5 * scaleMultiplier,
                                      paddingVertical: 1 * scaleMultiplier,
                                      borderRadius: 3 * scaleMultiplier,
                                      backgroundColor: 'rgba(239,68,68,0.28)',
                                      borderWidth: Math.max(0.5, 0.75 * scaleMultiplier),
                                      borderColor: '#EF4444',
                                    }
                                  : { marginLeft: 6 * scaleMultiplier }
                              }
                            >
                              <Text
                                style={[
                                  shadowStyle,
                                  {
                                    fontFamily: FONTS.mono,
                                    fontSize: 7.2 * scale,
                                    fontWeight: '700',
                                    color: ink,
                                    letterSpacing: 0.5 * scale,
                                  },
                                ]}
                              >
                                {tamperWarning}
                              </Text>
                            </View>
                          )}
                          {showNet && (
                            <View
                              style={
                                showPills
                                  ? {
                                      marginLeft: 6 * scaleMultiplier,
                                      paddingHorizontal: 4 * scaleMultiplier,
                                      paddingVertical: 1 * scaleMultiplier,
                                      borderRadius: 2 * scaleMultiplier,
                                      borderWidth: 0.75,
                                      borderColor: `rgba(${inkRgbCsv}, 0.55)`,
                                      backgroundColor: `rgba(${inkRgbCsv}, 0.14)`,
                                    }
                                  : { marginLeft: 6 * scaleMultiplier }
                              }
                            >
                              <Text
                                style={[
                                  styles.netPillText,
                                  shadowStyle,
                                  {
                                    color: tagInk,
                                    fontSize: 7.2 * scale,
                                    letterSpacing: 0.8 * scale,
                                  },
                                ]}
                              >
                                NET
                              </Text>
                            </View>
                          )}
                        </View>
                      )}
                      {config.logoUri && effectiveAlign === 'right' && (
                        <Image
                          source={{ uri: config.logoUri }}
                          style={{
                            width: logoSize,
                            height: logoSize,
                            marginLeft: 8 * scaleMultiplier,
                            borderRadius: 4 * scaleMultiplier,
                            opacity: config.logoOpacity,
                          }}
                          resizeMode="contain"
                        />
                      )}
                    </View>
                  );

                case 'project':
                  if (!hasProject) return null;
                  return (
                    <Text
                      key="project"
                      numberOfLines={1}
                      style={[
                        styles.projectText,
                        shadowStyle,
                        {
                          color: ink,
                          fontSize: 11 * scale,
                          textAlign: effectiveAlign,
                          marginBottom: 2 * scaleMultiplier,
                        },
                      ]}
                    >
                      {applyCase(config.projectName.trim())}
                    </Text>
                  );

                case 'asset':
                  if (!hasAsset && !hasInspector && !hasPtw && !hasPhase) return null;
                  return (
                    <Text
                      key="asset"
                      numberOfLines={2}
                      style={[
                        styles.monoMeta,
                        shadowStyle,
                        {
                          color: tagInk,
                          fontSize: 8.9 * scale,
                          textAlign: effectiveAlign,
                          marginBottom: 2 * scaleMultiplier,
                        },
                      ]}
                    >
                      {[
                        hasAsset
                          ? `${(config.assetPrefix || 'ASSET').trim()} ${config.assetTag.trim()}`
                          : null,
                        hasPtw ? `PTW ${config.ptwNumber.trim()}` : null,
                        hasInspector
                          ? `${(config.inspectorPrefix || 'EMP').trim()} ${config.inspectorName.trim()}`
                          : null,
                        hasPhase ? config.photoPhase.toUpperCase() : null,
                      ]
                        .filter(Boolean)
                        .join('  ·  ')}
                    </Text>
                  );

                case 'readings':
                  if (!hasReading) return null;
                  return (
                    <Text
                      key="readings"
                      numberOfLines={2}
                      style={[
                        styles.monoMeta,
                        shadowStyle,
                        {
                          color: ink,
                          fontSize: 9.6 * scale,
                          fontWeight: '700',
                          textAlign: effectiveAlign,
                          marginBottom: 2 * scaleMultiplier,
                        },
                      ]}
                    >
                      {`${(config.readingLabel || 'READ').trim().toUpperCase()}: ${config.readingValue.trim()}`}
                    </Text>
                  );

                case 'datetime':
                  if (!timeString) return null;
                  return (
                    <Text
                      key="datetime"
                      style={[
                        styles.monoTime,
                        shadowStyle,
                        {
                          fontFamily: primaryFont,
                          fontWeight: weight,
                          letterSpacing: letterSp,
                          color: ink,
                          fontSize: (isClassic ? 16 : 14.2) * scale * dtMult,
                          lineHeight: (isClassic ? 20 : 18) * scale * dtMult,
                          textAlign: effectiveAlign,
                        },
                      ]}
                    >
                      {applyCase(timeString)}
                    </Text>
                  );

                case 'divider':
                  if (
                    !showDividerLine ||
                    !isCard ||
                    (!coordString && !addressString && metaChips.length === 0 && !hasCustom)
                  ) {
                    return null;
                  }
                  return (
                    <View
                      key="divider"
                      style={{
                        alignSelf: 'stretch',
                        height: dividerH,
                        backgroundColor: dividerColor,
                        marginVertical: 5 * scaleMultiplier,
                      }}
                    />
                  );

                case 'address':
                  if (!addressString) return null;
                  return (
                    <Text
                      key="address"
                      numberOfLines={2}
                      style={[
                        styles.addressText,
                        shadowStyle,
                        {
                          color: ink,
                          fontSize: 10.6 * scale,
                          lineHeight: 14 * scale,
                          textAlign: effectiveAlign,
                          marginTop: isCard ? 0 : 2 * scaleMultiplier,
                        },
                      ]}
                    >
                      {applyCase(addressString)}
                    </Text>
                  );

                case 'coords':
                  if (!coordString) return null;
                  return (
                    <Text
                      key="coords"
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.8}
                      style={[
                        styles.monoMeta,
                        shadowStyle,
                        {
                          color: mutedInk,
                          fontSize: 10.2 * scale,
                          lineHeight: 13.5 * scale,
                          textAlign: effectiveAlign,
                          marginTop: 2 * scaleMultiplier,
                        },
                      ]}
                    >
                      {applyCase(coordString)}
                    </Text>
                  );

                case 'meta':
                  if (metaChips.length === 0) return null;
                  return (
                    <Text
                      key="meta"
                      numberOfLines={2}
                      style={[
                        styles.monoMeta,
                        shadowStyle,
                        {
                          color: mutedInk,
                          fontSize: 9.4 * scale,
                          lineHeight: 13 * scale,
                          textAlign: effectiveAlign,
                          marginTop: 2 * scaleMultiplier,
                        },
                      ]}
                    >
                      {metaChips.join('  ·  ')}
                    </Text>
                  );

                case 'note':
                  if (!hasCustom) return null;
                  return (
                    <Text
                      key="note"
                      numberOfLines={4}
                      style={[
                        styles.customText,
                        shadowStyle,
                        {
                          color: ink,
                          fontSize: 10.2 * scale,
                          lineHeight: 13.5 * scale,
                          textAlign: effectiveAlign,
                          marginTop: 4 * scaleMultiplier,
                        },
                      ]}
                    >
                      {applyCase(config.customText.trim())}
                    </Text>
                  );

                case 'footer':
                  if (!hasExtraFooter) return null;
                  return (
                    <Text
                      key="footer"
                      numberOfLines={2}
                      style={[
                        styles.monoMeta,
                        shadowStyle,
                        {
                          color: mutedInk,
                          fontSize: 8.6 * scale,
                          lineHeight: 12 * scale,
                          textAlign: effectiveAlign,
                          marginTop: 3 * scaleMultiplier,
                          letterSpacing: 0.4 * scale,
                        },
                      ]}
                    >
                      {applyCase(config.extraFooterText.trim())}
                    </Text>
                  );

                default:
                  return null;
              }
            };

            return orderedRows.map((rowId) => renderRow(rowId));
          })()}

          {showAcquiringPlaceholder && (
            <Text
              style={[
                styles.monoMeta,
                shadowStyle,
                {
                  color: tagInk,
                  fontSize: 9 * scale,
                  textAlign: effectiveAlign,
                  marginTop: 2 * scaleMultiplier,
                },
              ]}
            >
              GPS ACQUIRING...
            </Text>
          )}
        </View>
      </View>
    </View>
  );
});

function getAnchorStyle(
  position: WatermarkConfig['position'],
  marginPreset: MarginPreset,
  scaleMultiplier: number,
  marginPx?: number | null
): ViewStyle {
  const pad =
    (marginPx !== null && marginPx !== undefined
      ? marginPx
      : resolveMargin(marginPreset)) * scaleMultiplier;
  const base: ViewStyle = {
    position: 'absolute',
    left: pad,
    right: pad,
    top: pad,
    bottom: pad,
  };

  switch (position) {
    case 'top-left':
      return { ...base, justifyContent: 'flex-start', alignItems: 'flex-start' };
    case 'top-center':
      return { ...base, justifyContent: 'flex-start', alignItems: 'center' };
    case 'top-right':
      return { ...base, justifyContent: 'flex-start', alignItems: 'flex-end' };
    case 'center':
      return { ...base, justifyContent: 'center', alignItems: 'center' };
    case 'bottom-left':
      return { ...base, justifyContent: 'flex-end', alignItems: 'flex-start' };
    case 'bottom-center':
      return { ...base, justifyContent: 'flex-end', alignItems: 'center' };
    case 'bottom-right':
    default:
      return { ...base, justifyContent: 'flex-end', alignItems: 'flex-end' };
  }
}

const styles = StyleSheet.create({
  stampBox: {
    flexDirection: 'column',
  },
  topMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  microLabel: {
    fontFamily: FONTS.sansMedium,
    fontWeight: '700',
  },
  projectText: {
    fontFamily: FONTS.sansMedium,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  seqText: {
    fontFamily: FONTS.mono,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  netPill: {
    borderWidth: 0.75,
    borderColor: 'rgba(229, 159, 42, 0.55)',
    backgroundColor: 'rgba(229, 159, 42, 0.14)',
  },
  netPillText: {
    fontFamily: FONTS.mono,
    color: COLORS.accent,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  monoTime: {
    fontVariant: ['tabular-nums'],
  },
  addressText: {
    fontFamily: FONTS.sansMedium,
    fontWeight: '500',
  },
  monoMeta: {
    fontFamily: FONTS.mono,
    fontVariant: ['tabular-nums'],
  },
  customText: {
    fontFamily: FONTS.sans,
    fontWeight: '400',
  },
  technicalWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  technicalTop: {
    top: 0,
  },
  technicalBottom: {
    bottom: 0,
  },
  technicalBar: {
    width: '100%',
  },
  technicalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  technicalLeft: {
    flex: 1.05,
    paddingRight: 10,
    minWidth: 0,
  },
  technicalRight: {
    flex: 0.95,
    alignItems: 'flex-end',
    minWidth: 0,
  },
  inlineHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cornerLogoPlate: {
    position: 'absolute',
    backgroundColor: 'transparent',
  },
  quickEditDots: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(10, 12, 18, 0.84)',
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 12,
  },
});
