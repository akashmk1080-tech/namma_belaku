import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Animated,
  Easing,
  Alert,
  ScrollView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  checkForAppUpdate,
  downloadAndInstallApk,
  AppRelease,
  CURRENT_APP_VERSION,
  CURRENT_VERSION_CODE,
} from '../services/updateService';
import { Colors } from '../theme/colors';
import { StreetlightBackground } from './StreetlightBackground';
import {
  Sparkles,
  DownloadCloud,
  ShieldCheck,
  Zap,
  ArrowRight,
} from 'lucide-react-native';

interface AppSplashScreenProps {
  onFinish: () => void;
}

export const AppSplashScreen: React.FC<AppSplashScreenProps> = ({ onFinish }) => {
  const [installedVersion, setInstalledVersion] = useState<string>(CURRENT_APP_VERSION);
  const [installedVersionCode, setInstalledVersionCode] = useState<number>(CURRENT_VERSION_CODE);
  const [hasUpdateAvailable, setHasUpdateAvailable] = useState<boolean>(false);
  const [updateRelease, setUpdateRelease] = useState<AppRelease | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0); // 0 to 1
  const [downloadBytesText, setDownloadBytesText] = useState('0 MB / 82 MB');
  const [updateStatusText, setUpdateStatusText] = useState('');
  const [isDismissing, setIsDismissing] = useState(false);

  // Animations for smooth entrance under streetlight glow
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(20)).current;
  const pulseAnim = useRef(new Animated.Value(0.85)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;
  const autoEnterTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    // Smooth entrance animation
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 700,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 700,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    // Subtle pulsing animation on the streetlight logo aura
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 900,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.85,
          duration: 900,
          useNativeDriver: true,
        }),
      ])
    );
    pulseLoop.start();

    // Dynamically check Supabase for app updates against installed build code
    let isMounted = true;
    async function checkRelease() {
      try {
        const result = await checkForAppUpdate();
        if (isMounted) {
          setInstalledVersion(result.currentVersion);
          setInstalledVersionCode(result.currentVersionCode);

          if (result.updateAvailable && result.release) {
            // New update available: hold splash to display update/skip options
            setHasUpdateAvailable(true);
            setUpdateRelease(result.release);
          } else {
            // App is already updated/in latest version: DO NOT show update details
            setHasUpdateAvailable(false);
            setUpdateRelease(null);

            // Automatically transition into the app (faster on web browsers)
            autoEnterTimerRef.current = setTimeout(() => {
              if (isMounted && !isDismissing && !isUpdating) {
                handleDismiss();
              }
            }, Platform.OS === 'web' ? 950 : 1800);
          }
        }
      } catch (err) {
        console.warn('[SplashScreen] Update check note:', err);
        if (isMounted) {
          setHasUpdateAvailable(false);
          autoEnterTimerRef.current = setTimeout(() => {
            if (isMounted && !isDismissing && !isUpdating) {
              handleDismiss();
            }
          }, 1800);
        }
      }
    }
    checkRelease();

    return () => {
      isMounted = false;
      pulseLoop.stop();
      if (autoEnterTimerRef.current) {
        clearTimeout(autoEnterTimerRef.current);
      }
    };
  }, [fadeAnim, slideAnim, pulseAnim]);

  // Handle Dismiss (Enter app)
  const handleDismiss = () => {
    if (isDismissing) return;
    setIsDismissing(true);

    if (autoEnterTimerRef.current) {
      clearTimeout(autoEnterTimerRef.current);
    }

    Animated.timing(fadeAnim, {
      toValue: 0,
      duration: 300,
      useNativeDriver: true,
    }).start(() => {
      onFinish();
    });
  };

  // Handle Update and Restart - Downloads entirely inside the app without opening browser
  const handleUpdateAndRestart = async () => {
    if (!updateRelease || !updateRelease.apk_url) {
      Alert.alert('Update Notice', 'Download link is currently unavailable.');
      return;
    }

    if (autoEnterTimerRef.current) {
      clearTimeout(autoEnterTimerRef.current);
    }

    setIsUpdating(true);
    setDownloadProgress(0.05);
    setUpdateStatusText('Connecting to update server...');

    try {
      const result = await downloadAndInstallApk(
        updateRelease.apk_url,
        (ratio, writtenBytes, totalBytes) => {
          setDownloadProgress(ratio);
          Animated.timing(progressAnim, {
            toValue: ratio,
            duration: 150,
            useNativeDriver: false,
          }).start();

          const mbWritten = (writtenBytes / (1024 * 1024)).toFixed(1);
          const mbTotal = totalBytes > 0 ? (totalBytes / (1024 * 1024)).toFixed(1) : '82.2';
          setDownloadBytesText(`${mbWritten} MB / ${mbTotal} MB`);
          setUpdateStatusText(`Downloading Update: ${Math.round(ratio * 100)}%`);
        }
      );

      if (result.success) {
        setUpdateStatusText('Launching Android Package Installer...');
        Alert.alert(
          'Update Ready to Install',
          `The v${updateRelease.version} update package has been downloaded.\n\nAndroid Package Installer is opening now. Tap "Update" on the installer prompt to apply and restart the app.\n\n💡 Note: If Android reports "Package conflicts with an existing package", please uninstall the older preview version from your device home screen once so the new key signs in cleanly.`,
          [
            {
              text: 'Install Now',
              onPress: () => {
                setIsUpdating(false);
              },
            },
          ]
        );
      } else {
        Alert.alert(
          'Installation Guide',
          `Download could not launch the automatic installer (${result.error || 'Permission error'}).\n\nIf you see a package conflict, uninstall the previous version and reinstall.`,
          [{ text: 'OK', onPress: () => setIsUpdating(false) }]
        );
      }
    } catch (err: any) {
      console.warn('Update trigger error:', err);
      Alert.alert(
        'Update Notice',
        `Error during update: ${err?.message || 'Could not download package'}.\n\nIf "Package conflicts with an existing package" occurs, uninstall the previous build and install the new update.`
      );
      setIsUpdating(false);
    }
  };

  const percentInt = Math.min(100, Math.max(0, Math.round(downloadProgress * 100)));

  // Split release highlights
  const notesLines = updateRelease?.release_notes
    ? updateRelease.release_notes.split('\n').filter((l) => l.trim().length > 0)
    : [
        '• Gemini AI Vision 3.5 Engine: strict civic infrastructure audit',
        '• 360° Tactical Radar Scanner for BBMP & KEB Officers',
        '• Authentic night streetlight visuals and opening from shade animations',
        '• Real-time GPS location pinning and rapid defect dispatch',
      ];

  return (
    <StreetlightBackground isDark={true}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        <Animated.View
          style={[
            styles.container,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          {/* Top Karnataka State & Department Branding */}
          <View style={styles.topHeader}>
            <View style={styles.govBadge}>
              <ShieldCheck size={12} color={Colors.amber400} />
              <Text style={styles.govBadgeText}>GOVERNMENT OF KARNATAKA</Text>
            </View>
            <Text style={styles.deptText}>BBMP • BESCOM</Text>
          </View>

          {/* Central Streetlight Glowing Logo & Title */}
          <View style={styles.centerBrandSection}>
            <Animated.View style={[styles.auraGlow, { transform: [{ scale: pulseAnim }] }]}>
              <View style={styles.logoCircle}>
                <Zap size={38} color={Colors.amber400} />
              </View>
            </Animated.View>

            <Text style={styles.appName}>NAMMA BELAKU</Text>
            <Text style={styles.appNameKannada}>ನಮ್ಮ ಬೆಳಕು</Text>
            <Text style={styles.tagline}>
              Bengaluru Smart Streetlight & Power Utility System
            </Text>

            {/* Subtle loading pulse when app is in latest version */}
            {!hasUpdateAvailable && (
              <View style={styles.loadingPulseRow}>
                <ActivityIndicator size="small" color={Colors.amber400} />
                <Text style={styles.loadingPulseText}>Initializing civic grid...</Text>
              </View>
            )}
          </View>

          {/* Bottom Area: Conditional based on whether update is pending */}
          {hasUpdateAvailable && updateRelease ? (
            /* ========================================================== */
            /* CASE 1: REAL UPDATE AVAILABLE -> Show Update & Skip Options */
            /* ========================================================== */
            <View style={styles.updateCard}>
              <View style={styles.cardHeader}>
                <View style={styles.newReleaseBadge}>
                  <Sparkles size={12} color="#FFFFFF" />
                  <Text style={styles.newReleaseBadgeText}>
                    UPDATE AVAILABLE: v{updateRelease.version}
                  </Text>
                </View>
                <Text style={styles.buildTargetText}>Build {updateRelease.version_code}</Text>
              </View>

              <Text style={styles.releaseTitle} numberOfLines={2}>
                {updateRelease.title || `Namma Belaku v${updateRelease.version} is Ready`}
              </Text>

              {/* Highlights List */}
              <View style={styles.highlightsBox}>
                <ScrollView
                  style={{ maxHeight: 68 }}
                  showsVerticalScrollIndicator={false}
                  nestedScrollEnabled={true}
                >
                  {notesLines.slice(0, 3).map((line, idx) => (
                    <Text key={idx} style={styles.highlightText} numberOfLines={2}>
                      {line}
                    </Text>
                  ))}
                </ScrollView>
              </View>

              {/* In-App Live Download Progress Indicator (Does not redirect to Chrome) */}
              {isUpdating && (
                <View style={styles.progressContainer}>
                  <View style={styles.progressHeaderRow}>
                    <Text style={styles.progressStatusText}>
                      {updateStatusText || 'Downloading update in-app...'}
                    </Text>
                    <Text style={styles.progressPercentText}>{percentInt}%</Text>
                  </View>

                  <View style={styles.progressBarTrack}>
                    <View
                      style={[
                        styles.progressBarFill,
                        { width: `${Math.max(4, percentInt)}%` },
                      ]}
                    />
                  </View>

                  <View style={styles.progressFooterRow}>
                    <Text style={styles.progressBytesText}>{downloadBytesText}</Text>
                    <Text style={styles.progressSubHint}>Direct In-App Download</Text>
                  </View>
                </View>
              )}

              {/* 1. Primary Action: Update & Restart App */}
              <TouchableOpacity
                style={[styles.updateButton, isUpdating && styles.buttonDisabled]}
                onPress={handleUpdateAndRestart}
                activeOpacity={0.85}
                disabled={isUpdating}
              >
                {isUpdating ? (
                  <View style={styles.btnRow}>
                    <ActivityIndicator size="small" color="#FFFFFF" />
                    <Text style={styles.updateButtonText}>
                      Downloading ({percentInt}%)...
                    </Text>
                  </View>
                ) : (
                  <View style={styles.btnRow}>
                    <DownloadCloud size={18} color="#FFFFFF" />
                    <Text style={styles.updateButtonText}>
                      Update & Restart App (v{updateRelease.version})
                    </Text>
                  </View>
                )}
              </TouchableOpacity>

              {/* 2. Skip Option Placed Directly Below Update Option */}
              <TouchableOpacity
                style={styles.skipButton}
                onPress={handleDismiss}
                activeOpacity={0.7}
                disabled={isUpdating}
              >
                <View style={styles.skipRow}>
                  <Text style={styles.skipButtonText}>
                    Skip & Continue as v{installedVersion}
                  </Text>
                  <ArrowRight size={14} color="#94A3B8" />
                </View>
                <Text style={styles.skipSubText}>
                  App will work as the previous version itself
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            /* ========================================================== */
            /* CASE 2: APP IS UPDATED / LATEST VERSION                     */
            /* Do not show update details, just show version on bottom     */
            /* ========================================================== */
            <TouchableOpacity
              style={styles.bottomVersionSection}
              onPress={handleDismiss}
              activeOpacity={0.8}
            >
              <View style={styles.bottomVersionPill}>
                <Text style={styles.bottomVersionText}>
                  {Platform.OS === 'web'
                    ? `Web Portal • v${installedVersion}`
                    : `v${installedVersion} (Build ${installedVersionCode})`}
                </Text>
              </View>
              <Text style={styles.bottomGovText}>
                BBMP • BESCOM • Government of Karnataka
              </Text>
            </TouchableOpacity>
          )}
        </Animated.View>
      </SafeAreaView>
    </StreetlightBackground>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  govBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  govBadgeText: {
    color: Colors.amber400,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  deptText: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  centerBrandSection: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 'auto',
  },
  auraGlow: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: 'rgba(245, 158, 11, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(245, 158, 11, 0.45)',
    shadowColor: Colors.amber500,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 18,
    elevation: 10,
  },
  logoCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#0F1D38',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: Colors.amber400,
  },
  appName: {
    color: '#FFFFFF',
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: 2.5,
    textAlign: 'center',
  },
  appNameKannada: {
    color: Colors.amber400,
    fontSize: 18,
    fontWeight: '800',
    marginTop: 3,
    textAlign: 'center',
  },
  tagline: {
    color: '#CBD5E1',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 17,
  },
  loadingPulseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 22,
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.25)',
  },
  loadingPulseText: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  updateCard: {
    backgroundColor: 'rgba(15, 23, 42, 0.96)',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: 'rgba(245, 158, 11, 0.5)',
    padding: 16,
    marginBottom: 6,
    shadowColor: Colors.amber500,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 10,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  newReleaseBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.amber600,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 10,
  },
  newReleaseBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  buildTargetText: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '700',
  },
  releaseTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    lineHeight: 19,
    marginBottom: 6,
  },
  highlightsBox: {
    backgroundColor: 'rgba(30, 41, 59, 0.65)',
    borderRadius: 10,
    padding: 8,
    marginBottom: 10,
  },
  highlightText: {
    color: '#CBD5E1',
    fontSize: 11,
    lineHeight: 16,
    marginBottom: 2,
  },
  progressContainer: {
    backgroundColor: 'rgba(30, 41, 59, 0.85)',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.4)',
  },
  progressHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  progressStatusText: {
    color: '#F8FAFC',
    fontSize: 12,
    fontWeight: '700',
  },
  progressPercentText: {
    color: Colors.amber400,
    fontSize: 13,
    fontWeight: '900',
  },
  progressBarTrack: {
    height: 8,
    backgroundColor: '#0F172A',
    borderRadius: 4,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: Colors.amber500,
    borderRadius: 4,
  },
  progressFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 5,
  },
  progressBytesText: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '600',
  },
  progressSubHint: {
    color: Colors.amber400,
    fontSize: 10,
    fontWeight: '700',
  },
  updateButton: {
    backgroundColor: Colors.amber600,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.amber600,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 4,
  },
  buttonDisabled: {
    opacity: 0.85,
    backgroundColor: '#B45309',
  },
  btnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  updateButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  skipButton: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    marginTop: 6,
  },
  skipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  skipButtonText: {
    color: '#CBD5E1',
    fontSize: 13,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  skipSubText: {
    color: '#64748B',
    fontSize: 10,
    marginTop: 2,
    fontWeight: '500',
  },

  /* Clean Bottom Version Display for Updated / Latest Version */
  bottomVersionSection: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 8,
  },
  bottomVersionPill: {
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
    marginBottom: 6,
  },
  bottomVersionText: {
    color: '#F1F5F9',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  bottomGovText: {
    color: '#64748B',
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
});
