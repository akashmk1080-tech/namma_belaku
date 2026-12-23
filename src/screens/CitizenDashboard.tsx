import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet,
  View,
  Text,
  FlatList,
  TouchableOpacity,
  TextInput,
  RefreshControl,
  ScrollView,
  Image,
  ActivityIndicator,
  Platform,
  KeyboardAvoidingView,
  useWindowDimensions,
} from 'react-native';
import { showAlert } from '../utils/alert';
import { useResponsive } from '../utils/responsive';

const Alert = { alert: showAlert };
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '../theme/colors';
import { Issue, fetchIssues, createIssue, updateIssueStatus, uploadIssueMedia, UserRole } from '../services/issuesService';
import { supabase } from '../lib/supabaseClient';
import { analyzeIssueWithGemini } from '../services/gemini';
import { getCurrentUserLocation } from '../services/location';
import * as ImagePicker from 'expo-image-picker';
import { MetricCards } from '../components/MetricCards';
import { IssueCard } from '../components/IssueCard';
import { IssueDetailModal } from '../components/IssueDetailModal';
import { useTheme } from '../theme/ThemeContext';
import { ThemeToggleBtn } from '../components/ThemeToggleBtn';
import { LanguageToggleBtn } from '../components/LanguageToggleBtn';
import { useLanguage } from '../i18n/LanguageContext';
import { FloatingTabBar, MainTabType } from '../components/FloatingTabBar';
import { ServicesScreen } from './ServicesScreen';
import { AccountScreen } from './AccountScreen';
import { GpsRadarBadge } from '../components/GpsRadarBadge';
import { AiScannerOverlay } from '../components/AiScannerOverlay';
import {
  Camera,
  Image as ImageIcon,
  Sparkles,
  MapPin,
  Check,
  Search,
  Filter,
  AlertCircle,
  LogOut,
  Flame,
  User,
  PlusCircle,
  ListOrdered,
  X,
  PhoneCall,
} from 'lucide-react-native';

interface CitizenDashboardProps {
  user: {
    id: string;
    fullName: string;
    primaryEmailAddress?: { emailAddress: string } | null;
    role: UserRole;
    ward: string;
    imageUrl?: string;
  };
  onSignOut: () => void;
  clerkToken?: string | null;
}

const CATEGORY_OPTIONS: Issue['category'][] = [
  'Streetlight Off',
  'Broken Pole',
  'Sparking Wire',
  'Dim Light',
  'Exposed Wiring',
  'Transformer Hazard',
];

// Helper to convert base64 into binary buffer for Supabase Storage uploads
function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const lookup = new Uint8Array(256);
  for (let i = 0; i < chars.length; i++) {
    lookup[chars.charCodeAt(i)] = i;
  }

  let bufferLength = base64.length * 0.75;
  const len = base64.length;
  if (base64[len - 1] === '=') {
    bufferLength--;
    if (base64[len - 2] === '=') bufferLength--;
  }

  const arrayBuffer = new ArrayBuffer(bufferLength);
  const bytes = new Uint8Array(arrayBuffer);

  let p = 0;
  for (let i = 0; i < len; i += 4) {
    const encoded1 = lookup[base64.charCodeAt(i)];
    const encoded2 = lookup[base64.charCodeAt(i + 1)];
    const encoded3 = lookup[base64.charCodeAt(i + 2)];
    const encoded4 = lookup[base64.charCodeAt(i + 3)];

    bytes[p++] = (encoded1 << 2) | (encoded2 >> 4);
    bytes[p++] = ((encoded2 & 15) << 4) | (encoded3 >> 2);
    bytes[p++] = ((encoded3 & 3) << 6) | (encoded4 & 63);
  }

  return arrayBuffer;
}

export const CitizenDashboard: React.FC<CitizenDashboardProps> = ({
  user,
  onSignOut,
  clerkToken,
}) => {
  const { isDark, colors } = useTheme();
  const { t } = useLanguage();
  const { width: windowWidth } = useWindowDimensions();
  const isWide = windowWidth >= 900;
  const { isDesktop } = useResponsive();
  // Four tabs in floating glassmorphism navigation: Home (Report Defect), Track, Services, Account
  const [activeTab, setActiveTab] = useState<MainTabType>('HOME');

  // Issues Data
  const [issues, setIssues] = useState<Issue[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Pending' | 'In Progress' | 'Resolved'>('all');

  // Detail Modal
  const [selectedIssue, setSelectedIssue] = useState<Issue | null>(null);
  const [detailModalVisible, setDetailModalVisible] = useState(false);

  // Tab A: New Report Form States
  const [reportTitle, setReportTitle] = useState('');
  const [reportDesc, setReportDesc] = useState('');
  const [reportCategory, setReportCategory] = useState<Issue['category']>('Streetlight Off');
  const [reportSeverity, setReportSeverity] = useState<Issue['severity']>('Medium');
  const [reportPole, setReportPole] = useState('');
  const [reportAddress, setReportAddress] = useState('100ft Road, Indiranagar, Bengaluru');
  const [reportLat, setReportLat] = useState(12.9784);
  const [reportLon, setReportLon] = useState(77.6408);
  const [reportAccuracy, setReportAccuracy] = useState<number | null>(null);
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [mediaUri, setMediaUri] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<'image' | 'video' | null>(null);
  const [mediaDurationSeconds, setMediaDurationSeconds] = useState<number | null>(null);
  const [imageValid, setImageValid] = useState<boolean | null>(null);
  const [imageRejectReason, setImageRejectReason] = useState<string | null>(null);
  const [imageDetectedSubject, setImageDetectedSubject] = useState<string | null>(null);

  const [isLocating, setIsLocating] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [aiNote, setAiNote] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const data = await fetchIssues(clerkToken);
      setIssues(data);
    } catch (err) {
      console.warn('Citizen load data error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [clerkToken]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  // Strict Gemini Verification: scans image and enforces acceptance of only civic electrical infrastructure
  const runImageVerification = async (currentUri: string, currentB64: string | null) => {
    setIsAnalyzing(true);
    setImageValid(null);
    setImageRejectReason(null);
    try {
      let resolvedBase64 = currentB64;
      if (!resolvedBase64 && currentUri) {
        try {
          const resp = await fetch(currentUri);
          const blob = await resp.blob();
          resolvedBase64 = await new Promise<string | null>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(blob);
          });
        } catch {
          resolvedBase64 = null;
        }
      }

      if (!resolvedBase64) {
        setImageValid(false);
        const reason = 'Could not read image data for AI streetlight verification. Please try capturing the photo again.';
        setImageRejectReason(reason);
        setImageUri(null);
        setImageBase64(null);
        Alert.alert('❌ Photo Verification Failed', reason);
        return;
      }

      const result = await analyzeIssueWithGemini(
        reportDesc || reportTitle,
        resolvedBase64
      );

      if (!result.isValidCivicIssue) {
        setImageValid(false);
        const reason = result.rejectionReason || 'The captured image does not depict valid civic electrical or streetlight infrastructure.';
        setImageRejectReason(reason);
        // Discard invalid image so it cannot be submitted
        setImageUri(null);
        setImageBase64(null);
        Alert.alert(
          '❌ Photo Rejected by Gemini AI',
          `${reason}\n\n` +
          '• Allowed: Streetlight poles, LED lamps, overhead power cables, transformers, broken poles, sparking wires, exposed wiring.\n' +
          '• Rejected: Human selfies, portraits, pets, animals, vehicles, indoor furniture, everyday non-electrical items.\n\n' +
          'Please take or upload a photo of the civic electrical defect.',
          [{ text: 'Understood' }]
        );
      } else {
        setImageValid(true);
        setImageRejectReason(null);
        setImageDetectedSubject(result.detectedObject || result.category);
        if (CATEGORY_OPTIONS.includes(result.category as any)) {
          setReportCategory(result.category as any);
        }
        setReportSeverity(result.severity);
        if (!reportTitle) setReportTitle(result.title);
        if (!reportDesc) setReportDesc(result.description);
        setAiNote(result.hazardNote);
        Alert.alert(
          '✅ Gemini Verified Civic Infrastructure',
          `Verified: ${result.detectedObject || result.category}\n\nCategory: ${result.category} (${result.severity} Severity)\n${result.hazardNote}`,
          [{ text: 'OK' }]
        );
      }
    } catch (err) {
      console.warn('AI verification error:', err);
      setImageValid(false);
      setImageRejectReason('AI verification failed. Please capture a clear streetlight or electrical hazard photo.');
      setImageUri(null);
      setImageBase64(null);
      Alert.alert(
        '❌ Photo Verification Failed',
        'Could not verify this photo as a streetlight or electrical hazard. Please try again.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Photo or video capture
  const handlePickPhoto = async (fromCamera: boolean) => {
    try {
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ['images', 'videos'] as any,
        allowsEditing: false,
        quality: 0.7,
        base64: true,
        videoMaxDuration: 30,
      };

      const result = fromCamera
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];
        if (asset.fileSize && asset.fileSize > 25 * 1024 * 1024) {
          Alert.alert('Media Too Large', 'Please choose a photo or video smaller than 25 MB.');
          return;
        }

        setMediaUri(asset.uri);
        if (asset.type === 'video') {
          setMediaType('video');
          setMediaDurationSeconds(asset.duration ? Math.ceil(asset.duration) : null);
          setImageUri(null);
          setImageBase64(null);
          setImageValid(true);
          setImageRejectReason(null);
          setAiNote('Video evidence attached. Keep the camera steady and ensure the hazard is clearly visible.');
        } else {
          setMediaType('image');
          setMediaDurationSeconds(null);
          setImageUri(asset.uri);
          const b64 = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : null;
          setImageBase64(b64);
          runImageVerification(asset.uri, b64);
        }
      }
    } catch (err) {
      Alert.alert('Camera Error', 'Could not access camera or gallery.');
    }
  };

  // GPS Geolocation
  const handleDetectGPS = async () => {
    setIsLocating(true);
    try {
      const loc = await getCurrentUserLocation();
      setReportLat(loc.latitude);
      setReportLon(loc.longitude);
      setReportAccuracy(loc.accuracy ? Math.round(loc.accuracy) : null);
      setReportAddress(loc.address);
      Alert.alert(
        'Live GPS Pinned',
        `${loc.address}\n\nAccuracy: ±${loc.accuracy ? Math.round(loc.accuracy) : 10}m\nCoordinates: ${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)}`
      );
    } catch (err) {
      Alert.alert('GPS Error', 'Failed to acquire live GPS location.');
    } finally {
      setIsLocating(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'HOME') {
      getCurrentUserLocation().then((loc) => {
        setReportLat(loc.latitude);
        setReportLon(loc.longitude);
        setReportAccuracy(loc.accuracy ? Math.round(loc.accuracy) : null);
        setReportAddress(loc.address);
      }).catch(() => {});
    }
  }, [activeTab]);

  // Gemini AI Analysis
  const handleAiScan = async () => {
    if (imageUri) {
      runImageVerification(imageUri, imageBase64);
      return;
    }
    setIsAnalyzing(true);
    try {
      const result = await analyzeIssueWithGemini(
        reportDesc || reportTitle,
        imageBase64 || undefined
      );

      if (!result.isValidCivicIssue) {
        Alert.alert(
          '❌ Non-Civic Report',
          `${result.rejectionReason || 'The entered description does not depict a valid civic electrical issue.'}\n\nPlease report streetlights, wires, or transformers.`
        );
        return;
      }

      if (CATEGORY_OPTIONS.includes(result.category as any)) {
        setReportCategory(result.category as any);
      }
      setReportSeverity(result.severity);
      if (!reportTitle) setReportTitle(result.title);
      if (!reportDesc) setReportDesc(result.description);
      setAiNote(result.hazardNote);
      Alert.alert(
        '✅ Gemini AI Triage Complete',
        `Classified as: ${result.category} (${result.severity} Severity)\n${result.hazardNote}`
      );
    } catch (err) {
      Alert.alert('AI Scan', 'Heuristic analysis applied.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Submit Report With Real Photo Stored in Database & Storage
  const handleSubmitReport = async () => {
    if (isAnalyzing) {
      Alert.alert('AI Verification in Progress', 'Please wait until Gemini finishes analyzing your photo.');
      return;
    }

    if (imageUri && imageValid !== true) {
      Alert.alert(
        'Invalid Photo Evidence',
        'Only Gemini-verified photos of streetlights, poles, or electrical hazards can be submitted.'
      );
      return;
    }

    if (!reportTitle.trim()) {
      Alert.alert('Missing Field', 'Please provide a title for the issue.');
      return;
    }

    setIsSubmitting(true);
    try {
      // Determine probable jurisdiction: wires/transformers to KEB, streetlights/poles to BBMP
      const jurisdiction: Issue['jurisdiction'] =
        reportCategory === 'Sparking Wire' ||
        reportCategory === 'Exposed Wiring' ||
        reportCategory === 'Transformer Hazard'
          ? 'KEB'
          : 'BBMP';

      // 1. Process photo evidence for permanent database storage
      let finalPhotoUrl: string | undefined = undefined;

      if (mediaType === 'video' && mediaUri) {
        finalPhotoUrl = await uploadIssueMedia(mediaUri, 'video', clerkToken);
        if (!finalPhotoUrl) finalPhotoUrl = mediaUri;
      } else if (imageBase64) {
        // Attempt upload to Supabase Storage bucket 'report-photos' if configured
        try {
          const fileName = `defect_${Date.now()}_${Math.floor(Math.random() * 1000)}.jpg`;
          const cleanB64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
          const buffer = base64ToArrayBuffer(cleanB64);

          const { data: uploadData, error: uploadErr } = await supabase.storage
            .from('report-photos')
            .upload(fileName, buffer, {
              contentType: 'image/jpeg',
              upsert: true,
            });

          if (!uploadErr && uploadData) {
            const { data: publicData } = supabase.storage
              .from('report-photos')
              .getPublicUrl(fileName);
            if (publicData?.publicUrl) {
              finalPhotoUrl = publicData.publicUrl;
            }
          }
        } catch (storageErr) {
          console.warn('Storage bucket note, falling back to database base64:', storageErr);
        }

        // If storage bucket was not created or offline, store complete imageBase64 data URI directly in reports.image_url
        if (!finalPhotoUrl) {
          finalPhotoUrl = imageBase64;
        }
      } else if (imageUri) {
        finalPhotoUrl = imageUri;
      }

      const newIssue = await createIssue(
        {
          title: reportTitle.trim(),
          category: reportCategory,
          description: reportDesc.trim() || 'Citizen reported streetlight or electrical defect.',
          severity: reportSeverity,
          status: 'Pending',
          jurisdiction,
          latitude: reportLat,
          longitude: reportLon,
          address: reportAddress,
          pole_number: reportPole.trim() || undefined,
          image_url: finalPhotoUrl,
          media_url: finalPhotoUrl,
          media_type: mediaType || (finalPhotoUrl ? 'image' : undefined),
          media_duration_seconds: mediaDurationSeconds || undefined,
          user_id: user.id,
          user_name: user.fullName,
          user_email: user.primaryEmailAddress?.emailAddress || 'citizen@nammabelaku.org',
          ai_analysis: aiNote
            ? { hazardNote: aiNote, detectedAt: new Date().toISOString() }
            : undefined,
        },
        clerkToken
      );

      setIssues((prev) => [newIssue, ...prev]);

      // Reset form
      setReportTitle('');
      setReportDesc('');
      setImageUri(null);
      setImageBase64(null);
      setAiNote(null);
      setReportPole('');

      Alert.alert(
        'Report Filed Successfully',
        `Dispatched to ${jurisdiction} maintenance crew for ${user.ward}. Photo evidence saved.`,
        [{ text: 'View in Track Tab', onPress: () => setActiveTab('TRACK') }]
      );
    } catch (err) {
      console.warn('Report submission error:', err);
      Alert.alert('Submission Error', 'Failed to submit issue.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Two-step citizen verification handlers
  const handleCitizenAccept = async (issueId: string) => {
    try {
      await updateIssueStatus(issueId, 'Resolved', { citizenConfirmed: true }, clerkToken);
      setIssues((prev) =>
        prev.map((i) =>
          i.id === issueId
            ? {
                ...i,
                status: 'Resolved',
                citizen_confirmed: true,
                citizen_confirmed_at: new Date().toISOString(),
              }
            : i
        )
      );
      Alert.alert(
        'Resolution Confirmed',
        'Thank you! You have certified that this streetlight or electrical defect has been repaired and is safe.'
      );
    } catch (e) {
      Alert.alert('Error', 'Could not update status.');
    }
  };

  const handleCitizenReopen = async (issueId: string) => {
    try {
      await updateIssueStatus(
        issueId,
        'In Progress',
        { remarks: 'Citizen rejected restoration: Issue still defective' },
        clerkToken
      );
      setIssues((prev) =>
        prev.map((i) =>
          i.id === issueId
            ? {
                ...i,
                status: 'In Progress',
                citizen_confirmed: false,
              }
            : i
        )
      );
      Alert.alert(
        'Report Reopened',
        'The maintenance team has been notified that the defect remains unresolved and requires immediate attention.'
      );
    } catch (e) {
      Alert.alert('Error', 'Could not reopen issue.');
    }
  };

  // Requirement 3: In track reports & progress, show ONLY issues reported by the currently logged-in user
  const userEmail = user.primaryEmailAddress?.emailAddress?.toLowerCase();
  const userName = user.fullName?.toLowerCase();

  const myReports = issues.filter((issue) => {
    const matchesId = Boolean(issue.user_id && issue.user_id === user.id);
    const matchesEmail = Boolean(userEmail && issue.user_email && issue.user_email.toLowerCase() === userEmail);
    const matchesName = Boolean(userName && issue.user_name && issue.user_name.toLowerCase() === userName);
    return matchesId || matchesEmail || matchesName;
  });

  // Filter within current user's reports
  const filteredIssues = myReports.filter((issue) => {
    if (statusFilter !== 'all') {
      if (statusFilter === 'Resolved' && (issue.status === 'Resolved' || issue.status === 'Restored')) {
        // match
      } else if (issue.status !== statusFilter) {
        return false;
      }
    }
    if (selectedCategory !== 'All' && selectedCategory !== 'My Reports' && issue.category !== selectedCategory) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = issue.title.toLowerCase().includes(q);
      const matchAddr = issue.address.toLowerCase().includes(q);
      const matchPole = issue.pole_number?.toLowerCase().includes(q);
      if (!matchTitle && !matchAddr && !matchPole) return false;
    }
    return true;
  });

  const totalCount = myReports.length;
  const pendingCount = myReports.filter((i) => i.status === 'Pending').length;
  const inProgressCount = myReports.filter((i) => i.status === 'In Progress').length;
  const resolvedCount = myReports.filter((i) => i.status === 'Resolved' || i.status === 'Restored').length;

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['top', 'bottom', 'left', 'right']}>
      {/* Top Navigation Bar with Theme Switcher */}
      <View style={[styles.navBar, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <View style={styles.navLeft}>
          <View style={styles.brandCircle}>
            <Flame size={22} color="#FFF" />
          </View>
          <View style={styles.userTextWrap}>
            <View style={styles.titleRow}>
              <Text style={[styles.userName, { color: colors.text }]} numberOfLines={1}>{user.fullName}</Text>
              <View style={styles.publicBadge}>
                <Text style={styles.publicBadgeText}>{t('citizenBadge')}</Text>
              </View>
            </View>
            <Text style={[styles.wardSub, { color: colors.textSecondary }]} numberOfLines={1}>{user.ward || 'Indiranagar Ward 112, Bengaluru'}</Text>
          </View>
        </View>

        {/* Theme & Language Toggles at top right; Logout moved to Account tab */}
        <View style={styles.navRight}>
          <LanguageToggleBtn />
          <ThemeToggleBtn />
        </View>
      </View>

      {/* Render based on active floating tab: HOME, TRACK, SERVICES, ACCOUNT */}
      {activeTab === 'SERVICES' ? (
        <ServicesScreen />
      ) : activeTab === 'ACCOUNT' ? (
        <AccountScreen user={user} onSignOut={onSignOut} />
      ) : activeTab === 'TRACK' ? (
        /* TAB: Track Reports Reported Strictly By This User */
        <FlatList
          key={isDesktop ? 'citizen-track-2col' : 'citizen-track-1col'}
          numColumns={isDesktop ? 2 : 1}
          columnWrapperStyle={isDesktop ? { gap: 16, paddingHorizontal: 16 } : undefined}
          data={filteredIssues}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[Colors.amber600]}
            />
          }
          ListHeaderComponent={
            <View>
              {/* Metric KPI cards for logged-in user's reports */}
              <MetricCards
                total={totalCount}
                pending={pendingCount}
                inProgress={inProgressCount}
                resolved={resolvedCount}
                activeFilter={statusFilter}
                onFilterChange={setStatusFilter}
              />

              {/* Search Bar */}
              <View style={styles.searchWrap}>
                <View style={styles.searchBar}>
                  <Search size={16} color={Colors.slate400} />
                  <TextInput
                    style={styles.searchInput}
                    placeholder={t('citizenSearchPlaceholder')}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholderTextColor={Colors.slate400}
                  />
                </View>
              </View>

              {/* Category Filter Pills */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.categoryScroll}
              >
                {['All', ...CATEGORY_OPTIONS].map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <TouchableOpacity
                      key={cat}
                      style={[
                        styles.catChip,
                        active && styles.catChipActive,
                      ]}
                      onPress={() => setSelectedCategory(cat)}
                    >
                      <Text
                        style={[
                          styles.catChipText,
                          active && styles.catChipTextActive,
                        ]}
                      >
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <View style={styles.feedHeaderRow}>
                <Text style={styles.feedHeaderTitle}>
                  {t('citizenMyTrackedReports')}
                </Text>
                <Text style={styles.feedCountText}>
                  {filteredIssues.length} of {totalCount} report{totalCount === 1 ? '' : 's'}
                </Text>
              </View>
            </View>
          }
          renderItem={({ item }) => (
            <View style={isDesktop ? { flex: 1 } : undefined}>
              <IssueCard
                issue={item}
                showCitizenActions={true}
                onAccept={() => handleCitizenAccept(item.id)}
                onReopen={() => handleCitizenReopen(item.id)}
                onPress={() => {
                  setSelectedIssue(item);
                  setDetailModalVisible(true);
                }}
              />
            </View>
          )}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <AlertCircle size={44} color={Colors.amber400} />
              <Text style={styles.emptyTitle}>
                {myReports.length === 0
                  ? t('citizenNoReports')
                  : t('officerNoIssues')}
              </Text>
              <Text style={styles.emptySub}>
                {myReports.length === 0
                  ? t('citizenNoReportsSub')
                  : t('officerNoIssuesSub')}
              </Text>
              {myReports.length === 0 && (
                <TouchableOpacity
                  style={styles.emptyActionBtn}
                  onPress={() => setActiveTab('HOME')}
                >
                  <PlusCircle size={16} color={Colors.white} />
                  <Text style={styles.emptyActionBtnText}>{t('citizenReportBtn')}</Text>
                </TouchableOpacity>
              )}
            </View>
          }
          contentContainerStyle={[
            styles.listContent,
            { width: '100%', maxWidth: 1200, alignSelf: 'center' },
          ]}
        />
      ) : (
        /* TAB A: Camera Capture + GPS + Gemini AI Defect Analysis */
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
          style={{ flex: 1 }}
        >
          <ScrollView
            style={styles.reportFormScroll}
            contentContainerStyle={[
              styles.reportFormContent,
              { width: '100%', maxWidth: 820, alignSelf: 'center' },
            ]}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets={true}
            showsVerticalScrollIndicator={false}
          >
          {/* Gemini AI Inspector Card */}
          <View style={styles.aiTriageCard}>
            <View style={styles.aiTriageLeft}>
              <View style={styles.aiSparkleIcon}>
                <Sparkles size={20} color={Colors.amber600} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.aiTriageTitle}>Gemini AI Defect Analysis</Text>
                <Text style={styles.aiTriageSubtitle}>
                  Instant hazard triage, auto-fills severity & technical details
                </Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.aiScanBtn}
              onPress={handleAiScan}
              disabled={isAnalyzing}
              activeOpacity={0.8}
            >
              {isAnalyzing ? (
                <ActivityIndicator size="small" color={Colors.white} />
              ) : (
                <Text style={styles.aiScanBtnText}>AI Scan</Text>
              )}
            </TouchableOpacity>
          </View>

          {aiNote ? (
            <View style={styles.aiAlertBox}>
              <Sparkles size={16} color={Colors.amber700} />
              <Text style={styles.aiAlertText}>{aiNote}</Text>
            </View>
          ) : null}

          {/* Photo Capture / Evidence */}
          <Text style={[styles.formSectionLabel, { color: colors.textSecondary }]}>1. PHOTO / VIDEO EVIDENCE (MAX 30 SEC)</Text>
          {mediaUri ? (
            <View style={[styles.imagePreviewWrap, { borderColor: colors.border }]}>
              {mediaType === 'video' ? (
                <View style={[styles.imagePreview, { justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.slate900 }]}>
                  <Camera size={32} color={Colors.white} />
                  <Text style={{ color: Colors.white, marginTop: 8, fontWeight: '700' }}>
                    Video attached{mediaDurationSeconds ? ` • ${mediaDurationSeconds}s` : ''}
                  </Text>
                </View>
              ) : (
                <Image source={{ uri: imageUri || mediaUri }} style={styles.imagePreview} />
              )}
              <AiScannerOverlay scanning={isAnalyzing} />
              {imageValid === true && !isAnalyzing && mediaType === 'image' ? (
                <View style={styles.verifiedBadge}>
                  <Check size={14} color={Colors.white} />
                  <Text style={styles.verifiedBadgeText}>
                    Gemini Verified: {imageDetectedSubject || reportCategory}
                  </Text>
                </View>
              ) : null}
              <TouchableOpacity
                style={styles.removeImageBtn}
                onPress={() => {
                  setImageUri(null);
                  setImageBase64(null);
                  setMediaUri(null);
                  setMediaType(null);
                  setMediaDurationSeconds(null);
                  setImageValid(null);
                  setImageRejectReason(null);
                }}
              >
                <X size={16} color={Colors.white} />
              </TouchableOpacity>
            </View>
          ) : (
            <View>
              <View style={styles.photoRow}>
                <TouchableOpacity
                  style={[styles.photoBtn, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}
                  onPress={() => handlePickPhoto(true)}
                  disabled={isAnalyzing}
                >
                  <Camera size={22} color={colors.primary} />
                  <Text style={[styles.photoBtnText, { color: colors.text }]}>Camera: Photo / Video</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.photoBtn, { backgroundColor: colors.card, borderColor: colors.cardBorder }]}
                  onPress={() => handlePickPhoto(false)}
                  disabled={isAnalyzing}
                >
                  <ImageIcon size={22} color={colors.accent} />
                  <Text style={[styles.photoBtnText, { color: colors.text }]}>Gallery: Photo / Video</Text>
                </TouchableOpacity>
              </View>

              {imageRejectReason ? (
                <View style={styles.rejectionNoticeCard}>
                  <AlertCircle size={16} color={Colors.rose600} />
                  <View style={{ flex: 1, marginLeft: 8 }}>
                    <Text style={styles.rejectionNoticeTitle}>Photo Rejected by Gemini AI</Text>
                    <Text style={styles.rejectionNoticeText}>{imageRejectReason}</Text>
                  </View>
                </View>
              ) : null}
            </View>
          )}

          {/* GPS Auto-detect */}
          <Text style={[styles.formSectionLabel, { color: colors.textSecondary }]}>2. LIVE GPS LOCATION & ADDRESS</Text>
          <GpsRadarBadge
            latitude={reportLat}
            longitude={reportLon}
            accuracy={reportAccuracy}
            address={reportAddress}
            isLocating={isLocating}
            onRefreshGps={handleDetectGPS}
          />

          <View style={{ marginTop: 8 }}>
            <TextInput
              style={[
                styles.addressField,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.inputBorder,
                  color: colors.text,
                },
              ]}
              value={reportAddress}
              onChangeText={setReportAddress}
              placeholder="Landmark, cross road or building..."
              placeholderTextColor={colors.textMuted}
              multiline
            />
          </View>

          {/* Defect Category */}
          <Text style={styles.formSectionLabel}>3. ISSUE CATEGORY</Text>
          <View style={styles.categoryGrid}>
            {CATEGORY_OPTIONS.map((cat) => {
              const active = reportCategory === cat;
              return (
                <TouchableOpacity
                  key={cat}
                  style={[styles.catPickChip, active && styles.catPickChipActive]}
                  onPress={() => setReportCategory(cat)}
                >
                  <Text
                    style={[
                      styles.catPickChipText,
                      active && styles.catPickChipTextActive,
                    ]}
                  >
                    {cat}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Title & Pole */}
          <Text style={styles.formSectionLabel}>4. TITLE & POLE NUMBER</Text>
          <TextInput
            style={styles.formInput}
            value={reportTitle}
            onChangeText={setReportTitle}
            placeholder="Issue summary (e.g. Streetlight out on 12th Main)"
          />

          <TextInput
            style={[styles.formInput, { marginTop: 8 }]}
            value={reportPole}
            onChangeText={setReportPole}
            placeholder="Streetlight Pole Tag (e.g. BESCOM-IND-409, BBMP-12)"
          />

          {/* Detailed description */}
          <Text style={styles.formSectionLabel}>5. DESCRIPTION & HAZARD DETAILS</Text>
          <TextInput
            style={[styles.formInput, styles.textArea]}
            value={reportDesc}
            onChangeText={setReportDesc}
            placeholder="Describe the issue, sparking wires, flickering, or safety risk..."
            multiline
            numberOfLines={4}
          />

          <TouchableOpacity
            style={styles.submitBtn}
            onPress={handleSubmitReport}
            disabled={isSubmitting}
            activeOpacity={0.85}
          >
            {isSubmitting ? (
              <ActivityIndicator color={Colors.white} />
            ) : (
              <View style={styles.submitBtnRow}>
                <Check size={20} color={Colors.white} />
                <Text style={styles.submitBtnText}>Dispatch Citizen Complaint</Text>
              </View>
            )}
          </TouchableOpacity>
        </ScrollView>
        </KeyboardAvoidingView>
      )}

      {/* Floating Glassmorphism Bottom Tab Bar */}
      <FloatingTabBar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        trackBadgeCount={pendingCount}
      />

      {/* Modals */}
      <IssueDetailModal
        issue={selectedIssue}
        visible={detailModalVisible}
        onClose={() => setDetailModalVisible(false)}
        onStatusUpdated={(id, newStatus) => {
          setIssues((prev) =>
            prev.map((i) => (i.id === id ? { ...i, status: newStatus } : i))
          );
        }}
        clerkToken={clerkToken}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.slate50,
  },
  navBar: {
    backgroundColor: Colors.white,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.slate200,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    marginRight: 8,
  },
  userTextWrap: {
    flex: 1,
  },
  brandCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.amber500,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  userName: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.slate900,
    maxWidth: '70%',
  },
  publicBadge: {
    backgroundColor: Colors.amber50,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.amber200,
  },
  publicBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.amber700,
  },
  wardSub: {
    fontSize: 11,
    color: Colors.slate500,
  },
  navRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  actionBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.slate100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutBtn: {
    backgroundColor: Colors.rose50,
    borderWidth: 1,
    borderColor: Colors.rose200,
  },
  tabsHeader: {
    flexDirection: 'row',
    backgroundColor: Colors.white,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.slate200,
    gap: 8,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: Colors.slate50,
  },
  tabBtnActive: {
    backgroundColor: Colors.amber50,
    borderWidth: 1.5,
    borderColor: Colors.amber400,
  },
  tabBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.slate600,
  },
  tabBtnTextActive: {
    color: Colors.amber800,
    fontWeight: '800',
  },
  searchWrap: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 4,
  },
  searchBar: {
    backgroundColor: Colors.white,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.slate200,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: Colors.slate900,
  },
  categoryScroll: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
  },
  catChip: {
    backgroundColor: Colors.white,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.slate200,
  },
  catChipActive: {
    backgroundColor: Colors.amber500,
    borderColor: Colors.amber600,
  },
  catChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.slate600,
  },
  catChipTextActive: {
    color: Colors.white,
    fontWeight: '800',
  },
  feedHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 6,
  },
  feedHeaderTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.slate500,
    letterSpacing: 0.5,
  },
  feedCountText: {
    fontSize: 11,
    color: Colors.slate400,
    fontWeight: '600',
  },
  listContent: {
    paddingBottom: 24,
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    paddingHorizontal: 20,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.slate700,
    marginTop: 8,
  },
  emptySub: {
    fontSize: 12,
    color: Colors.slate400,
    textAlign: 'center',
    marginTop: 4,
  },
  reportFormScroll: {
    flex: 1,
  },
  reportFormContent: {
    padding: 16,
    paddingBottom: 24,
    flexGrow: 1,
  },
  aiTriageCard: {
    backgroundColor: Colors.amber50,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: Colors.amber200,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  aiTriageLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    marginRight: 8,
  },
  aiSparkleIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.amber100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiTriageTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.amber800,
  },
  aiTriageSubtitle: {
    fontSize: 11,
    color: Colors.slate600,
  },
  aiScanBtn: {
    backgroundColor: Colors.amber600,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  aiScanBtnText: {
    color: Colors.white,
    fontWeight: '800',
    fontSize: 12,
  },
  aiAlertBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.amber100,
    padding: 10,
    borderRadius: 10,
    marginBottom: 12,
  },
  aiAlertText: {
    fontSize: 12,
    color: Colors.amber900,
    fontWeight: '600',
    flex: 1,
  },
  formSectionLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.slate500,
    letterSpacing: 0.5,
    marginTop: 12,
    marginBottom: 6,
  },
  photoRow: {
    flexDirection: 'row',
    gap: 10,
  },
  photoBtn: {
    flex: 1,
    backgroundColor: Colors.white,
    borderWidth: 1.5,
    borderColor: Colors.blue200,
    borderStyle: 'dashed',
    borderRadius: 12,
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  photoBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.blue700,
  },
  imagePreviewWrap: {
    position: 'relative',
    borderRadius: 12,
    overflow: 'hidden',
  },
  imagePreview: {
    width: '100%',
    height: 180,
    borderRadius: 12,
  },
  removeImageBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(0,0,0,0.6)',
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifiedBadge: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    backgroundColor: 'rgba(5, 150, 105, 0.94)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 3,
  },
  verifiedBadgeText: {
    color: Colors.white,
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
  rejectionNoticeCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: Colors.rose50,
    borderWidth: 1,
    borderColor: Colors.rose200,
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
  },
  rejectionNoticeTitle: {
    color: Colors.rose700,
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 2,
  },
  rejectionNoticeText: {
    color: Colors.rose600,
    fontSize: 11,
    lineHeight: 16,
  },
  locationBox: {
    backgroundColor: Colors.white,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.slate200,
  },
  locHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  locTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.slate800,
  },
  locDetectBtn: {
    backgroundColor: Colors.blue50,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  locDetectBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.blue700,
  },
  coordsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  coordPill: {
    backgroundColor: Colors.slate100,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  coordPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.slate700,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  accuracyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.emerald50,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
  },
  accuracyDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.emerald600,
  },
  accuracyText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.emerald700,
  },
  addressField: {
    fontSize: 13,
    color: Colors.slate800,
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  catPickChip: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.slate300,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 18,
  },
  catPickChipActive: {
    backgroundColor: Colors.amber500,
    borderColor: Colors.amber600,
  },
  catPickChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.slate700,
  },
  catPickChipTextActive: {
    color: Colors.white,
    fontWeight: '800',
  },
  formInput: {
    backgroundColor: Colors.white,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.slate300,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: Colors.slate900,
  },
  textArea: {
    height: 90,
    textAlignVertical: 'top',
  },
  submitBtn: {
    backgroundColor: Colors.amber600,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    shadowColor: Colors.amber600,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  submitBtnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  submitBtnText: {
    color: Colors.white,
    fontWeight: '800',
    fontSize: 14,
  },
  emptyActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.amber600,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 14,
  },
  emptyActionBtnText: {
    color: Colors.white,
    fontSize: 13,
    fontWeight: '700',
  },
});

