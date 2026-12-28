import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  Modal,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { COLORS, FONTS, MAX_CHROME_FONT_SCALE, RADII } from '../theme/tokens';
import type { CapturedMediaItem } from '../types/watermark';
import { formatTimestamp } from '../utils/formats';
import { showAlert } from './AppAlert';

type GalleryFilter = 'all' | 'photo' | 'video';

interface GalleryModalProps {
  visible: boolean;
  items: CapturedMediaItem[];
  onClose: () => void;
  onSelect: (item: CapturedMediaItem) => void;
  onDelete: (id: string) => void;
}

export const GalleryModal: React.FC<GalleryModalProps> = ({
  visible,
  items,
  onClose,
  onSelect,
  onDelete,
}) => {
  const [filter, setFilter] = useState<GalleryFilter>('all');
  const insets = useSafeInsets();
  const { width } = useWindowDimensions();
  const numColumns = width > 600 ? 4 : 3;
  const gap = 3;
  const cellSize = Math.floor((width - gap * (numColumns + 1)) / numColumns);

  const filtered = useMemo(() => {
    if (filter === 'all') return items;
    return items.filter((i) => i.type === filter);
  }, [filter, items]);

  const savedCount = useMemo(
    () => items.filter((i) => i.savedToLibrary).length,
    [items]
  );

  const confirmDelete = (item: CapturedMediaItem) => {
    showAlert(
      `Remove #${String(item.sequenceNumber).padStart(4, '0')}?`,
      'Removes this entry from the in-app gallery. Copies already saved in your phone Gallery stay safe.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: () => onDelete(item.id) },
      ]
    );
  };

  const exportCsvLog = async () => {
    if (items.length === 0) {
      showAlert('Nothing to Export', 'Capture at least one photo or video first.');
      return;
    }
    const esc = (val: string | null | undefined) => {
      const s = (val ?? '').replace(/"/g, '""');
      return `"${s}"`;
    };
    const header = 'Seq,Type,Timestamp,Address,Coordinates,Resolution,SavedToPhone,AuditDetails';
    const rows = items.map((it) =>
      [
        `#${String(it.sequenceNumber).padStart(4, '0')}`,
        it.type,
        esc(formatTimestamp(it.timestamp, 0, false)),
        esc(it.address),
        esc(it.coordinates),
        it.width && it.height ? `${it.width}x${it.height}` : '',
        it.savedToLibrary ? 'YES' : 'NO',
        esc(it.summary),
      ].join(',')
    );
    const csv = '\uFEFF' + [header, ...rows].join('\r\n');

    try {
      if (Platform.OS !== 'web' && (await Sharing.isAvailableAsync())) {
        const stamp = new Date().toISOString().slice(0, 10);
        const csvFile = new File(Paths.cache, `GridProof_Log_${stamp}.csv`);
        csvFile.create({ intermediates: true, overwrite: true });
        await csvFile.write(csv, { encoding: 'utf8' });
        await Sharing.shareAsync(csvFile.uri, {
          mimeType: 'text/csv',
          dialogTitle: 'Export GridProof Inspection Log (CSV)',
          UTI: 'public.comma-separated-values-text',
        });
        return;
      }
    } catch {
      // Fall back to text share if file write/share fails
    }

    await Share.share({
      title: 'GridProof Inspection Log (CSV)',
      message: csv,
    });
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        {/* Header */}
        <View
          style={[
            styles.header,
            {
              paddingTop: Math.max(insets.top, 10) + 8,
              paddingLeft: Math.max(16, insets.left + 8),
              paddingRight: Math.max(16, insets.right + 8),
            },
          ]}
        >
          <View>
            <Text maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} style={styles.title}>
              FIELD GALLERY
            </Text>
            <Text maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} style={styles.subtitle}>
              {items.length} TOTAL · {savedCount} SYNCED TO PHONE
            </Text>
          </View>
          <View style={styles.headerActions}>
            {items.length > 0 && (
              <Pressable onPress={() => void exportCsvLog()} style={styles.csvBtn} hitSlop={8}>
                <Ionicons name="document-text-outline" size={14} color={COLORS.accent} />
                <Text maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} style={styles.csvText}>
                  CSV
                </Text>
              </Pressable>
            )}
            <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={10}>
              <Ionicons name="close" size={20} color={COLORS.textPrimary} />
            </Pressable>
          </View>
        </View>

        {/* Filter Strip */}
        <View style={styles.filterBar}>
          {([
            ['all', 'ALL'],
            ['photo', 'PHOTOS'],
            ['video', 'VIDEOS'],
          ] as [GalleryFilter, string][]).map(([id, label]) => {
            const active = filter === id;
            return (
              <Pressable
                key={id}
                onPress={() => setFilter(id)}
                style={[styles.filterBtn, active && styles.filterBtnActive]}
              >
                <Text
                  maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}
                  style={[styles.filterText, active && styles.filterTextActive]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {filtered.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Ionicons name="images-outline" size={44} color={COLORS.textMuted} />
            <Text style={styles.emptyTitle}>
              {items.length === 0 ? 'NO CAPTURES YET' : `NO ${filter.toUpperCase()}S`}
            </Text>
            <Text style={styles.emptySub}>
              Every capture saves in the in-app Gallery and auto-syncs to your phone Gallery when Auto-Save is enabled.
            </Text>
          </View>
        ) : (
          <FlatList
            data={filtered}
            keyExtractor={(item) => item.id}
            numColumns={numColumns}
            key={numColumns}
            initialNumToRender={15}
            maxToRenderPerBatch={12}
            windowSize={5}
            removeClippedSubviews={Platform.OS === 'android'}
            getItemLayout={(_, index) => ({
              length: cellSize + gap,
              offset: (cellSize + gap) * Math.floor(index / numColumns),
              index,
            })}
            contentContainerStyle={{
              padding: gap,
              paddingLeft: Math.max(gap, insets.left),
              paddingRight: Math.max(gap, insets.right),
              paddingBottom: Math.max(insets.bottom, 12) + 16,
            }}
            columnWrapperStyle={{ gap, marginBottom: gap }}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => onSelect(item)}
                onLongPress={() => confirmDelete(item)}
                style={[styles.cell, { width: cellSize, height: cellSize }]}
              >
                {item.type === 'photo' ? (
                  <Image
                    source={{ uri: item.uri }}
                    style={StyleSheet.absoluteFill}
                    resizeMode="cover"
                    fadeDuration={0}
                  />
                ) : (
                  <View style={styles.videoCell}>
                    <Ionicons name="videocam" size={26} color={COLORS.accent} />
                    <Text style={styles.videoLabel}>VIDEO</Text>
                  </View>
                )}

                <View style={styles.seqCorner}>
                  <Text style={styles.seqCornerText}>
                    #{String(item.sequenceNumber).padStart(4, '0')}
                  </Text>
                </View>

                <View style={styles.cellFooter}>
                  <Text style={styles.cellTime} numberOfLines={1}>
                    {formatTimestamp(item.timestamp, 47, false)}
                  </Text>
                  {item.savedToLibrary && (
                    <Ionicons name="checkmark-circle" size={11} color={COLORS.ok} />
                  )}
                </View>
              </Pressable>
            )}
          />
        )}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.hairline,
    backgroundColor: COLORS.surface,
  },
  title: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: COLORS.textPrimary,
  },
  subtitle: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.hairlineStrong,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceElevated,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  csvBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 36,
    paddingHorizontal: 11,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
    backgroundColor: COLORS.accentDim,
  },
  csvText: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.accent,
    letterSpacing: 0.8,
  },
  filterBar: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.hairline,
  },
  filterBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.hairline,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
  },
  filterBtnActive: {
    backgroundColor: COLORS.accent,
    borderColor: COLORS.accent,
  },
  filterText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: COLORS.textSecondary,
  },
  filterTextActive: {
    color: COLORS.black,
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 36,
    gap: 10,
  },
  emptyTitle: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: COLORS.textPrimary,
  },
  emptySub: {
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  cell: {
    backgroundColor: COLORS.surfaceElevated,
    overflow: 'hidden',
    position: 'relative',
  },
  videoCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#121216',
    gap: 4,
  },
  videoLabel: {
    fontFamily: FONTS.mono,
    fontSize: 9,
    fontWeight: '700',
    color: COLORS.textSecondary,
    letterSpacing: 1,
  },
  seqCorner: {
    position: 'absolute',
    top: 4,
    left: 4,
    paddingHorizontal: 4,
    paddingVertical: 1.5,
    borderRadius: 3,
    backgroundColor: 'rgba(0,0,0,0.68)',
  },
  seqCornerText: {
    fontFamily: FONTS.mono,
    fontSize: 8.5,
    fontWeight: '700',
    color: COLORS.accent,
    fontVariant: ['tabular-nums'],
  },
  cellFooter: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 5,
    paddingVertical: 3,
    backgroundColor: 'rgba(0,0,0,0.68)',
  },
  cellTime: {
    fontFamily: FONTS.mono,
    fontSize: 9,
    color: COLORS.textPrimary,
    fontVariant: ['tabular-nums'],
  },
});
