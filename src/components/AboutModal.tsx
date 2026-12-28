import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { useSafeInsets } from '../hooks/useSafeInsets';
import { COLORS, FONTS, MAX_CHROME_FONT_SCALE, RADII } from '../theme/tokens';
import { showAlert } from './AppAlert';

interface AboutModalProps {
  visible: boolean;
  onClose: () => void;
}

const APP_VERSION = Constants.expoConfig?.version ?? '1.0.1';
const SUPPORT_EMAIL = 'arnavkhari.77@gmail.com';
const GITHUB_URL = 'https://github.com/Tanjiro-77';
const DEV_PHOTO = require('../../assets/developer-photo.jpg');
const APP_ICON = require('../../assets/icon.png');
const PG_EMBLEM = require('../../assets/logos/powergrid-emblem.png');

const PILLARS = [
  {
    key: 'powergrid',
    title: 'POWERGRID',
    subtitle: 'Field-Ready',
    icon: 'flash' as const,
    color: '#F5A524',
    detail:
      'Built for 765kV / 400kV / 220kV substation O&M, tower patrolling, PTW/LOTO safety audits, CAT-I/II/III defect priority, and meter reading documentation.',
  },
  {
    key: 'integrity',
    title: 'Tamper Guard',
    subtitle: 'Audit Proof',
    icon: 'shield-checkmark' as const,
    color: '#22C55E',
    detail:
      'Network-verified clock offset, automatic Mock-GPS & >2 min clock-drift warnings, deterministic ID-XXXXXX verify hashes, and EXIF metadata embedding.',
  },
  {
    key: 'custom',
    title: '100% Editable',
    subtitle: 'Zero Lock-In',
    icon: 'options' as const,
    color: '#38BDF8',
    detail:
      '61 timestamp formats, 11-row live reordering, editable prefixes, custom logos, mini-map, rotating compass dial, saved profiles, and CSV log export.',
  },
  {
    key: 'privacy',
    title: '100% Free',
    subtitle: 'Zero Ads',
    icon: 'lock-closed' as const,
    color: '#A78BFA',
    detail:
      'No subscriptions, no pop-up ads, no trackers, no watermarks forcing you to upgrade. Photos and logs stay strictly on your device.',
  },
];

const TECH_STACK = [
  {
    id: 'rn',
    name: 'React Native',
    role: '0.88 Fabric UI',
    note: 'Isolated sensor components and native-driver animations for fast response on field phones.',
    icon: 'logo-react' as const,
    color: '#38BDF8',
  },
  {
    id: 'expo',
    name: 'Expo SDK 58',
    role: 'Camera + Sensors',
    note: 'CameraX capture, built-in QR/barcode asset scanner, fused compass, and MediaStore gallery writer.',
    icon: 'layers' as const,
    color: '#A78BFA',
  },
  {
    id: 'osm',
    name: 'OpenStreetMap',
    role: 'Live Tiles',
    note: 'Free keyless street & OpenTopoMap tiles centered accurately on GPS coordinates.',
    icon: 'map' as const,
    color: '#22C55E',
  },
  {
    id: 'weather',
    name: 'Open-Meteo',
    role: 'Ambient Temp',
    note: 'Privacy-friendly keyless weather for substation IR thermography & field logs.',
    icon: 'partly-sunny' as const,
    color: '#F5A524',
  },
  {
    id: 'exif',
    name: 'EXIF + CSV',
    role: 'Audit Export',
    note: 'Writes Asset ID, PTW #, readings, and GPS directly inside photo EXIF and spreadsheet CSV logs.',
    icon: 'document-text' as const,
    color: '#F87171',
  },
];

const FEEDBACK_CATS = ['Bug Report', 'UI Polish', 'POWERGRID Feature', 'Performance'];

export const AboutModal: React.FC<AboutModalProps> = ({ visible, onClose }) => {
  const insets = useSafeInsets();
  const [activePillarKey, setActivePillarKey] = useState(PILLARS[0].key);
  const [activeTechId, setActiveTechId] = useState(TECH_STACK[0].id);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [feedbackCat, setFeedbackCat] = useState('POWERGRID Feature');
  const [feedbackNote, setFeedbackNote] = useState('');

  const pulse = useRef(new Animated.Value(1)).current;
  const eggCount = useRef(0);

  useEffect(() => {
    if (!visible) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.3,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, visible]);

  const activePillar = PILLARS.find((p) => p.key === activePillarKey) ?? PILLARS[0];
  const activeTech = TECH_STACK.find((t) => t.id === activeTechId) ?? TECH_STACK[0];

  const openUrl = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      showAlert('Unable to Open Link', url);
    }
  };

  const handleShare = async () => {
    try {
      await Share.share({
        message: `GridProof v${APP_VERSION} — free, ad-free enterprise timestamp & inspection camera built for POWERGRID field teams by Arnav Khari.`,
      });
    } catch {
      // cancelled
    }
  };

  const handleSendFeedback = () => {
    const subject = encodeURIComponent(`GridProof v${APP_VERSION}: [${feedbackCat}]`);
    const body = encodeURIComponent(
      `Hi Arnav,\n\nCategory: ${feedbackCat}\nApp: GridProof v${APP_VERSION}\nPlatform: ${Platform.OS.toUpperCase()}\n\nDetails:\n${feedbackNote.trim() || '[Write your message here]'}\n`
    );
    void openUrl(`mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`);
  };

  const handleSignatureTap = () => {
    eggCount.current += 1;
    if (eggCount.current >= 5) {
      eggCount.current = 0;
      showAlert('GridProof Certified', '100% Free · Zero Ads · Built with obsession by Arnav Khari.', undefined, { tone: 'success' });
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        {/* SOLID HEADER */}
        <View
          style={[
            styles.header,
            {
              paddingTop: Math.max(insets.top, 10) + 8,
              paddingLeft: Math.max(14, insets.left + 8),
              paddingRight: Math.max(14, insets.right + 8),
            },
          ]}
        >
          <Pressable onPress={onClose} style={styles.headerBtn} hitSlop={8}>
            <Ionicons name="chevron-back" size={20} color={COLORS.textPrimary} />
          </Pressable>
          <View style={styles.headerCenter}>
            <View style={styles.headerTitleRow}>
              <Image source={APP_ICON} style={styles.headerLogo} />
              <Text maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} style={styles.headerTitle}>
                About GridProof
              </Text>
            </View>
            <Text style={styles.headerSub}>v{APP_VERSION} · Enterprise Edition</Text>
          </View>
          <Pressable onPress={() => void handleShare()} style={styles.headerBtn} hitSlop={8}>
            <Ionicons name="share-social-outline" size={18} color={COLORS.accent} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.content,
            {
              paddingLeft: Math.max(14, insets.left + 8),
              paddingRight: Math.max(14, insets.right + 8),
              paddingBottom: Math.max(insets.bottom, 12) + 36,
            },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* FULL-BLEED EDITORIAL CREATOR POSTER */}
          <Pressable onPress={() => setPhotoOpen(true)} style={styles.posterCard}>
            <Image
              source={DEV_PHOTO}
              style={styles.posterImg}
              resizeMode="cover"
              fadeDuration={0}
            />
            <View style={styles.posterTopStrip} />
            <View style={styles.posterTopBar}>
              <View style={styles.posterBrandPill}>
                <Image source={PG_EMBLEM} style={styles.posterBrandIcon} resizeMode="contain" />
                <Text style={styles.posterBrandText}>GRIDPROOF</Text>
              </View>
              <View style={styles.activeDevPill}>
                <Animated.View style={[styles.activeDevDot, { opacity: pulse }]} />
                <Text style={styles.activeDevText}>ACTIVE DEV</Text>
              </View>
            </View>

            <View style={styles.posterScrim}>
              <View style={styles.posterEyebrowRow}>
                <View style={styles.eyebrowPill}>
                  <Text style={styles.eyebrowText}>CREATOR & ARCHITECT</Text>
                </View>
                <View style={styles.expandChip}>
                  <Ionicons name="expand-outline" size={11} color={COLORS.white} />
                  <Text style={styles.expandText}>Portrait</Text>
                </View>
              </View>

              <Text style={styles.posterName}>Arnav Khari</Text>
              <Text style={styles.posterBio}>
                Built GridProof from scratch for POWERGRID & utility field teams — fast, offline-ready, tamper-aware, and 100% free with zero ads.
              </Text>

              <View style={styles.posterActions}>
                <Pressable
                  onPress={(e) => {
                    e?.stopPropagation?.();
                    void openUrl(`mailto:${SUPPORT_EMAIL}?subject=GridProof%20v${APP_VERSION}%20Feedback`);
                  }}
                  style={styles.primaryBtn}
                >
                  <Ionicons name="mail-outline" size={15} color={COLORS.black} />
                  <Text style={styles.primaryBtnText}>Email Arnav</Text>
                </Pressable>

                <Pressable
                  onPress={(e) => {
                    e?.stopPropagation?.();
                    void openUrl(GITHUB_URL);
                  }}
                  style={styles.secondaryBtn}
                >
                  <Ionicons name="logo-github" size={15} color={COLORS.white} />
                  <Text style={styles.secondaryBtnText}>GitHub</Text>
                </Pressable>
              </View>
            </View>
          </Pressable>

          {/* KPI STRIP */}
          <View style={styles.kpiStrip}>
            <View style={styles.kpiItem}>
              <Text style={[styles.kpiVal, { color: COLORS.accent }]}>61</Text>
              <Text style={styles.kpiLbl}>FORMATS</Text>
            </View>
            <View style={styles.kpiDiv} />
            <View style={styles.kpiItem}>
              <Text style={[styles.kpiVal, { color: '#38BDF8' }]}>11</Text>
              <Text style={styles.kpiLbl}>ROW SLOTS</Text>
            </View>
            <View style={styles.kpiDiv} />
            <View style={styles.kpiItem}>
              <Text style={[styles.kpiVal, { color: COLORS.ok }]}>0</Text>
              <Text style={styles.kpiLbl}>ADS</Text>
            </View>
            <View style={styles.kpiDiv} />
            <View style={styles.kpiItem}>
              <Text style={[styles.kpiVal, { color: COLORS.textPrimary }]}>100%</Text>
              <Text style={styles.kpiLbl}>FREE</Text>
            </View>
          </View>

          {/* 2×2 ARCHITECTURE BENTO */}
          <Text style={styles.sectionLabel}>PLATFORM ARCHITECTURE</Text>
          <View style={styles.bentoGrid}>
            {PILLARS.map((p) => {
              const active = activePillarKey === p.key;
              return (
                <Pressable
                  key={p.key}
                  onPress={() => setActivePillarKey(p.key)}
                  style={[
                    styles.bentoTile,
                    active && { borderColor: p.color, backgroundColor: '#191C24' },
                  ]}
                >
                  <View style={[styles.bentoIconWrap, { backgroundColor: `${p.color}22` }]}>
                    <Ionicons name={p.icon} size={18} color={p.color} />
                  </View>
                  <Text style={styles.bentoTitle}>{p.title}</Text>
                  <Text style={styles.bentoSub}>{p.subtitle}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={[styles.spotlightCard, { borderColor: `${activePillar.color}55` }]}>
            <Text style={[styles.spotlightTitle, { color: activePillar.color }]}>
              {activePillar.title.toUpperCase()} · {activePillar.subtitle.toUpperCase()}
            </Text>
            <Text style={styles.spotlightBody}>{activePillar.detail}</Text>
          </View>

          {/* TECH STACK */}
          <Text style={styles.sectionLabel}>BUILT WITH</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
            {TECH_STACK.map((t) => {
              const active = activeTechId === t.id;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => setActiveTechId(t.id)}
                  style={[styles.techChip, active && { borderColor: t.color, backgroundColor: `${t.color}20` }]}
                >
                  <Ionicons name={t.icon} size={14} color={active ? t.color : COLORS.textSecondary} />
                  <Text style={[styles.techChipText, active && { color: t.color }]}>{t.name}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <View style={styles.techCard}>
            <Text style={[styles.techRole, { color: activeTech.color }]}>
              {activeTech.name} · {activeTech.role}
            </Text>
            <Text style={styles.techNote}>{activeTech.note}</Text>
          </View>

          {/* FEEDBACK COMPOSER */}
          <Text style={styles.sectionLabel}>SEND FEEDBACK OR BUG REPORT</Text>
          <View style={styles.feedbackCard}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
              {FEEDBACK_CATS.map((cat) => {
                const active = feedbackCat === cat;
                return (
                  <Pressable
                    key={cat}
                    onPress={() => setFeedbackCat(cat)}
                    style={[styles.catChip, active && styles.catChipActive]}
                  >
                    <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                      {cat.toUpperCase()}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <TextInput
              style={styles.feedbackInput}
              value={feedbackNote}
              onChangeText={setFeedbackNote}
              placeholder="Write a suggestion, POWERGRID requirement, or bug..."
              placeholderTextColor={COLORS.textMuted}
              multiline
              maxLength={400}
            />
            <Pressable onPress={handleSendFeedback} style={styles.sendBtn}>
              <Ionicons name="paper-plane-outline" size={15} color={COLORS.black} />
              <Text style={styles.sendBtnText}>SEND TO {SUPPORT_EMAIL.toUpperCase()}</Text>
            </Pressable>
          </View>

          {/* FOOTER SIGNATURE */}
          <Pressable onPress={handleSignatureTap} style={styles.footerSign}>
            <Text style={styles.footerTitle}>GridProof Enterprise · v{APP_VERSION}</Text>
            <Text style={styles.footerSub}>
              Designed & Engineered by Arnav Khari · Made for POWERGRID Field Teams
            </Text>
          </Pressable>
        </ScrollView>

        {/* FULL PORTRAIT MODAL */}
        <Modal
          visible={photoOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setPhotoOpen(false)}
        >
          <Pressable style={styles.photoBackdrop} onPress={() => setPhotoOpen(false)}>
            <Image source={DEV_PHOTO} style={styles.photoFull} resizeMode="contain" />
            <Text style={styles.photoCaption}>Arnav Khari · Creator of GridProof</Text>
          </Pressable>
        </Modal>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 12,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.hairline,
  },
  headerBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: COLORS.hairlineStrong,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    alignItems: 'center',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  headerLogo: {
    width: 20,
    height: 20,
    borderRadius: 5,
  },
  headerTitle: {
    fontFamily: FONTS.sansMedium,
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  headerSub: {
    fontFamily: FONTS.mono,
    fontSize: 9.5,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  content: {
    paddingHorizontal: 14,
    paddingTop: 14,
  },
  posterCard: {
    height: 380,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
    backgroundColor: '#111318',
    position: 'relative',
  },
  posterImg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  posterTopStrip: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: COLORS.accent,
  },
  posterTopBar: {
    position: 'absolute',
    top: 14,
    left: 14,
    right: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  posterBrandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(10,12,16,0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  posterBrandIcon: {
    width: 18,
    height: 18,
    borderRadius: 3,
    backgroundColor: '#FFFFFF',
  },
  posterBrandText: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: COLORS.white,
  },
  activeDevPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(12,32,20,0.82)',
    borderWidth: 1,
    borderColor: 'rgba(34,197,94,0.48)',
  },
  activeDevDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.ok,
  },
  activeDevText: {
    fontFamily: FONTS.mono,
    fontSize: 9,
    fontWeight: '700',
    color: '#86EFAC',
    letterSpacing: 0.7,
  },
  posterScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 28,
    paddingBottom: 16,
    backgroundColor: 'rgba(8, 9, 12, 0.80)',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.12)',
  },
  posterEyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  eyebrowPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.accentDim,
    borderWidth: 1,
    borderColor: COLORS.accentBorder,
  },
  eyebrowText: {
    fontFamily: FONTS.mono,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: COLORS.accent,
  },
  expandChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  expandText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10,
    color: COLORS.white,
  },
  posterName: {
    fontFamily: FONTS.sansMedium,
    fontSize: 24,
    fontWeight: '800',
    color: COLORS.white,
    letterSpacing: -0.3,
  },
  posterBio: {
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    lineHeight: 18,
    color: 'rgba(248,250,252,0.82)',
    marginTop: 4,
    marginBottom: 12,
  },
  posterActions: {
    flexDirection: 'row',
    gap: 8,
  },
  primaryBtn: {
    flex: 1.3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.accent,
  },
  primaryBtnText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.black,
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  secondaryBtnText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.white,
  },
  kpiStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    paddingVertical: 14,
    borderRadius: RADII.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.hairline,
  },
  kpiItem: {
    flex: 1,
    alignItems: 'center',
  },
  kpiDiv: {
    width: StyleSheet.hairlineWidth,
    height: 28,
    backgroundColor: COLORS.hairlineStrong,
  },
  kpiVal: {
    fontFamily: FONTS.mono,
    fontSize: 18,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  kpiLbl: {
    fontFamily: FONTS.mono,
    fontSize: 8.5,
    letterSpacing: 0.9,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  sectionLabel: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: COLORS.textSecondary,
    marginTop: 18,
    marginBottom: 8,
    marginLeft: 2,
  },
  bentoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  bentoTile: {
    width: '48.7%',
    padding: 13,
    borderRadius: RADII.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.hairline,
  },
  bentoIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  bentoTitle: {
    fontFamily: FONTS.sansMedium,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  bentoSub: {
    fontFamily: FONTS.sans,
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  spotlightCard: {
    marginTop: 10,
    padding: 14,
    borderRadius: RADII.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
  },
  spotlightTitle: {
    fontFamily: FONTS.mono,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.9,
    marginBottom: 5,
  },
  spotlightBody: {
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.textPrimary,
  },
  techChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.hairline,
    marginRight: 7,
  },
  techChipText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  techCard: {
    padding: 13,
    borderRadius: RADII.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.hairline,
  },
  techRole: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 3,
  },
  techNote: {
    fontFamily: FONTS.sans,
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.textSecondary,
  },
  feedbackCard: {
    padding: 13,
    borderRadius: RADII.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.hairline,
  },
  catChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.hairline,
    marginRight: 6,
  },
  catChipActive: {
    backgroundColor: COLORS.accentDim,
    borderColor: COLORS.accent,
  },
  catChipText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 9.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  catChipTextActive: {
    color: COLORS.accent,
  },
  feedbackInput: {
    fontFamily: FONTS.sans,
    fontSize: 13,
    color: COLORS.textPrimary,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.hairlineStrong,
    borderRadius: RADII.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 74,
    textAlignVertical: 'top',
    marginBottom: 10,
  },
  sendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 12,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.accent,
  },
  sendBtnText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: COLORS.black,
  },
  footerSign: {
    alignItems: 'center',
    marginTop: 24,
    paddingVertical: 10,
  },
  footerTitle: {
    fontFamily: FONTS.mono,
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  footerSub: {
    fontFamily: FONTS.sans,
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 3,
    textAlign: 'center',
  },
  photoBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.96)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  photoFull: {
    width: '100%',
    height: '78%',
  },
  photoCaption: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 14,
  },
});
