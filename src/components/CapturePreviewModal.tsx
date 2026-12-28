import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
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

export const CapturePreviewModal: React.FC<CapturePreviewModalProps> = ({
  item,
  onClose,
  onSave,
  onUseGhost,
  onDelete,
  saving,
}) => {
  const insets = useSafeInsets();
  const [sharing, setSharing] = useState(false);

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

  return (
    <Modal
      visible={Boolean(item)}
      animationType="fade"
      transparent={false}
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        {/* CLEAN FULL-SCREEN PHOTO OR PLAYABLE VIDEO */}
        <View style={styles.previewWrap}>
          {item.type === 'photo' ? (
            <Image
              source={{ uri: item.uri }}
              style={styles.previewImage}
              resizeMode="contain"
              fadeDuration={0}
            />
          ) : (
            <VideoPreviewPlayer key={item.uri} uri={item.uri} />
          )}
        </View>

        {/* MINIMAL TOP ACTIONS */}
        <View
          pointerEvents="box-none"
          style={[
            styles.topBar,
            {
              top: Platform.OS === 'android' ? 12 : insets.top + 6,
              left: Math.max(12, insets.left),
              right: Math.max(12, insets.right),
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
              >
                <Ionicons name="layers-outline" size={18} color={COLORS.accent} />
              </Pressable>
            )}
            <Pressable
              onPress={() => void handleShare()}
              style={styles.circleBtn}
              hitSlop={6}
              disabled={sharing}
            >
              {sharing ? (
                <ActivityIndicator size="small" color={COLORS.textPrimary} />
              ) : (
                <Ionicons name="share-outline" size={18} color={COLORS.textPrimary} />
              )}
            </Pressable>
            {onDelete && (
              <Pressable
                onPress={() => {
                  onDelete(item.id);
                  onClose();
                }}
                style={styles.circleBtn}
                hitSlop={6}
              >
                <Ionicons name="trash-outline" size={18} color={COLORS.error} />
              </Pressable>
            )}
            <Pressable onPress={onClose} style={styles.circleBtn} hitSlop={6}>
              <Ionicons name="close" size={20} color={COLORS.textPrimary} />
            </Pressable>
          </View>
        </View>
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
});
