import React, { useMemo, useRef } from 'react';
import { Image, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { COLORS, FONTS } from '../theme/tokens';
import type { LogoSize, MapStyleId, OverlayCorner } from '../types/watermark';

interface MiniMapOverlayProps {
  latitude: number | null;
  longitude: number | null;
  zoom: number;
  size: LogoSize;
  opacity: number;
  position: OverlayCorner;
  mapStyle: MapStyleId;
  visible: boolean;
  scaleMultiplier?: number;
  forExport?: boolean;
  textColor?: string;
  accentColor?: string;
  onTilesReady?: () => void;
}

const SIZE_MAP: Record<LogoSize, number> = {
  sm: 78,
  md: 102,
  lg: 128,
};

const TILE_PX = 256;

function latLonToTilePixel(lat: number, lon: number, zoom: number) {
  const n = Math.pow(2, zoom);
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const latRad = (clampedLat * Math.PI) / 180;
  const xFloat = ((lon + 180) / 360) * n;
  const yFloat =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  const tileX = Math.floor(xFloat);
  const tileY = Math.floor(yFloat);
  const offsetX = (xFloat - tileX) * TILE_PX;
  const offsetY = (yFloat - tileY) * TILE_PX;
  return { tileX, tileY, offsetX, offsetY, n };
}

function getCornerStyle(corner: OverlayCorner, scaleMultiplier: number): ViewStyle {
  const inset = 12 * scaleMultiplier;
  switch (corner) {
    case 'top-left':
      return { top: inset, left: inset };
    case 'top-right':
      return { top: inset, right: inset };
    case 'bottom-left':
      return { bottom: inset, left: inset };
    case 'bottom-right':
    default:
      return { bottom: inset, right: inset };
  }
}

function getTileUrl(style: MapStyleId, z: number, x: number, y: number): string {
  if (style === 'topo') {
    return `https://a.tile.opentopomap.org/${z}/${x}/${y}.png`;
  }
  return `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
}

export const MiniMapOverlay: React.FC<MiniMapOverlayProps> = React.memo(({
  latitude,
  longitude,
  zoom,
  size,
  opacity,
  position,
  mapStyle,
  visible,
  scaleMultiplier = 1,
  forExport = false,
  textColor,
  accentColor,
  onTilesReady,
}) => {
  const ink = textColor || '#F5F5F7';
  const pinColor = accentColor || COLORS.accent;
  const boxSize = Math.round((SIZE_MAP[size] ?? SIZE_MAP.sm) * scaleMultiplier);
  const loadedKeysRef = useRef<Set<string>>(new Set());

  const tileData = useMemo(() => {
    if (latitude === null || longitude === null) return null;
    const maxZ = mapStyle === 'topo' ? 17 : 18;
    const clampedZoom = Math.max(13, Math.min(maxZ, Math.round(zoom)));
    const { tileX, tileY, offsetX, offsetY, n } = latLonToTilePixel(
      latitude,
      longitude,
      clampedZoom
    );

    const startX = offsetX < TILE_PX / 2 ? tileX - 1 : tileX;
    const startY = offsetY < TILE_PX / 2 ? tileY - 1 : tileY;
    const tileScale = 0.62 * scaleMultiplier;
    const tileDrawSize = Math.round(TILE_PX * tileScale);
    const pinXInGrid = ((tileX - startX) * TILE_PX + offsetX) * tileScale;
    const pinYInGrid = ((tileY - startY) * TILE_PX + offsetY) * tileScale;

    const wrapX = (x: number) => ((x % n) + n) % n;
    const tiles = [
      { key: 'tl', x: wrapX(startX), y: startY, left: 0, top: 0 },
      { key: 'tr', x: wrapX(startX + 1), y: startY, left: tileDrawSize, top: 0 },
      { key: 'bl', x: wrapX(startX), y: startY + 1, left: 0, top: tileDrawSize },
      {
        key: 'br',
        x: wrapX(startX + 1),
        y: startY + 1,
        left: tileDrawSize,
        top: tileDrawSize,
      },
    ].filter((t) => t.y >= 0 && t.y < n);

    const leftOffset = Math.round(boxSize / 2 - pinXInGrid);
    const topOffset = Math.round(boxSize / 2 - pinYInGrid);

    return { tiles, clampedZoom, tileDrawSize, leftOffset, topOffset };
  }, [boxSize, latitude, longitude, mapStyle, scaleMultiplier, zoom]);

  if (!visible) return null;
  if (!tileData) {
    if (forExport) return null;
    return (
      <View
        pointerEvents="none"
        style={[
          styles.placeholder,
          getCornerStyle(position, scaleMultiplier),
          {
            width: boxSize,
            height: boxSize,
            opacity: opacity * 0.8,
            borderRadius: 6 * scaleMultiplier,
          },
        ]}
      >
        <Text style={[styles.placeholderText, { fontSize: 10 * scaleMultiplier, color: ink }]}>MAP</Text>
        <Text style={[styles.placeholderSub, { fontSize: 7.5 * scaleMultiplier, color: ink, opacity: 0.85 }]}>NO FIX</Text>
      </View>
    );
  }

  return (
    <View
      pointerEvents="none"
      style={[
        styles.frame,
        getCornerStyle(position, scaleMultiplier),
        {
          width: boxSize,
          height: boxSize,
          opacity,
          borderRadius: 6 * scaleMultiplier,
          borderWidth: Math.max(1, 1 * scaleMultiplier),
        },
      ]}
    >
      <View
        style={{
          position: 'absolute',
          width: tileData.tileDrawSize * 2,
          height: tileData.tileDrawSize * 2,
          left: tileData.leftOffset,
          top: tileData.topOffset,
        }}
      >
        {tileData.tiles.map((t) => (
          <Image
            key={`${mapStyle}-${t.key}`}
            source={{
              uri: getTileUrl(mapStyle, tileData.clampedZoom, t.x, t.y),
              headers: { 'User-Agent': 'GridProofCamera/1.0' },
            }}
            style={{
              position: 'absolute',
              left: t.left,
              top: t.top,
              width: tileData.tileDrawSize,
              height: tileData.tileDrawSize,
            }}
            fadeDuration={0}
            onLoadEnd={
              onTilesReady
                ? () => {
                    loadedKeysRef.current.add(t.key);
                    if (loadedKeysRef.current.size >= tileData.tiles.length) {
                      onTilesReady();
                    }
                  }
                : undefined
            }
          />
        ))}
      </View>

      {/* Contrast / Mono tint */}
      <View
        style={[
          styles.vignette,
          {
            backgroundColor:
              mapStyle === 'mono' ? 'rgba(10,12,18,0.38)' : 'rgba(0,0,0,0.08)',
          },
        ]}
      />

      {/* Precision Crosshair Pin */}
      <View style={styles.pinWrap}>
        <View
          style={[
            styles.pinRing,
            {
              width: 18 * scaleMultiplier,
              height: 18 * scaleMultiplier,
              borderRadius: 9 * scaleMultiplier,
              borderWidth: Math.max(1.2, 1.5 * scaleMultiplier),
              borderColor: pinColor,
            },
          ]}
        />
        <View
          style={[
            styles.pinDot,
            {
              width: 5 * scaleMultiplier,
              height: 5 * scaleMultiplier,
              borderRadius: 2.5 * scaleMultiplier,
              backgroundColor: pinColor,
            },
          ]}
        />
      </View>

      {/* Zoom & Attribution Micro-Bar */}
      <View
        style={[
          styles.badgeBar,
          { left: 4 * scaleMultiplier, right: 4 * scaleMultiplier, bottom: 3 * scaleMultiplier },
        ]}
      >
        <Text
          style={[
            styles.badgeText,
            {
              color: ink,
              fontSize: 7.5 * scaleMultiplier,
              paddingHorizontal: 3 * scaleMultiplier,
              borderRadius: 2 * scaleMultiplier,
            },
          ]}
        >
          Z{tileData.clampedZoom}
        </Text>
        <Text
          style={[
            styles.osmText,
            {
              color: ink,
              opacity: 0.88,
              fontSize: 6.5 * scaleMultiplier,
              paddingHorizontal: 2.5 * scaleMultiplier,
              borderRadius: 2 * scaleMultiplier,
            },
          ]}
        >
          {mapStyle === 'topo' ? '©OTM' : '©OSM'}
        </Text>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  frame: {
    position: 'absolute',
    overflow: 'hidden',
    backgroundColor: '#111214',
    borderColor: 'rgba(255,255,255,0.28)',
  },
  vignette: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  pinWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinRing: {
    position: 'absolute',
    borderColor: COLORS.accent,
    backgroundColor: 'rgba(229,159,42,0.18)',
  },
  pinDot: {
    backgroundColor: COLORS.accent,
  },
  badgeBar: {
    position: 'absolute',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  badgeText: {
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: '#F5F5F7',
    backgroundColor: 'rgba(0,0,0,0.62)',
    overflow: 'hidden',
  },
  osmText: {
    fontFamily: FONTS.sans,
    color: 'rgba(255,255,255,0.85)',
    backgroundColor: 'rgba(0,0,0,0.52)',
    overflow: 'hidden',
  },
  placeholder: {
    position: 'absolute',
    borderWidth: 1,
    borderColor: COLORS.hairlineStrong,
    backgroundColor: 'rgba(12,12,14,0.68)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderText: {
    fontFamily: FONTS.mono,
    fontWeight: '700',
    color: COLORS.textSecondary,
    letterSpacing: 1,
  },
  placeholderSub: {
    fontFamily: FONTS.mono,
    color: COLORS.accent,
    marginTop: 2,
  },
});
