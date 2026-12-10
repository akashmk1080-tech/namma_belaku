import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Alert,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '../theme/colors';
import { Issue, createIssue, uploadIssueMedia } from '../services/issuesService';
import { analyzeIssueWithGemini, AIAnalysisResult } from '../services/gemini';
import { getCurrentUserLocation } from '../services/location';
import { AiScannerOverlay } from './AiScannerOverlay';
import * as ImagePicker from 'expo-image-picker';
import {
  X,
  Camera,
  Image as ImageIcon,
  Sparkles,
  MapPin,
  Check,
  AlertTriangle,
  Lightbulb,
  Zap,
  ShieldAlert,
} from 'lucide-react-native';

interface ReportModalProps {
  visible: boolean;
  onClose: () => void;
  onIssueCreated: (issue: Issue) => void;
  user: {
    id?: string;
    fullName?: string | null;
    primaryEmailAddress?: { emailAddress?: string } | null;
  } | null;
  clerkToken?: string | null;
}

const CATEGORIES: Issue['category'][] = [
  'Streetlight Off',
  
  'Broken Pole',
  'Sparking Wire',
  'Dim Light',
  'Exposed Wiring',
  'Transformer Hazard',
];

export const ReportModal: React.FC<ReportModalProps> = ({
  visible,
  onClose,
  onIssueCreated,
  user,
  clerkToken,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<Issue['category']>('Streetlight Off');
  const [severity, setSeverity] = useState<Issue['severity']>('Medium');
  const [poleNumber, setPoleNumber] = useState('');
  const [address, setAddress] = useState('100ft Road, Indiranagar, Bengaluru');
  const [latitude, setLatitude] = useState(12.9784);
  const [longitude, setLongitude] = useState(77.6408);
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

  React.useEffect(() => {
    if (visible && address === '100ft Road, Indiranagar, Bengaluru') {
      getCurrentUserLocation()
        .then((loc) => {
          setLatitude(loc.latitude);
          setLongitude(loc.longitude);
          setAddress(loc.address);
        })
        .catch(() => {});
    }
  }, [visible]);

  // Run strict Gemini verification on the selected photo
  const runImageAudit = async (currentUri: string, currentB64: string | null) => {
    setIsAnalyzing(true);
    setImageValid(null);
    setImageRejectReason(null);
    try {
      const res: AIAnalysisResult = await analyzeIssueWithGemini(
        description || title,
        currentB64 || undefined
      );

      if (!res.isValidCivicIssue) {
        setImageValid(false);
        const reason = res.rejectionReason || 'The captured image does not depict valid civic electrical infrastructure.';
        setImageRejectReason(reason);
        // Discard invalid image so it cannot be submitted
        setImageUri(null);
        setImageBase64(null);
        Alert.alert(
          '❌ Photo Rejected by Gemini AI',
          `${reason}\n\n• Allowed: Streetlight poles, LED lamps, overhead wire hazards, transformers, broken poles, sparking wires, exposed wiring.\n• Rejected: Human photos/selfies, pets, living things, vehicles, furniture, everyday non-electrical objects.\n\nPlease take a clear photo of the civic defect.`,
          [{ text: 'Understood' }]
        );
      } else {
        setImageValid(true);
        setImageRejectReason(null);
        setImageDetectedSubject(res.detectedObject || res.category);
        if (CATEGORIES.includes(res.category as any)) {
          setCategory(res.category as any);
        }
        setSeverity(res.severity);
        if (!title) {
          setTitle(res.title);
        }
        if (!description) {
          setDescription(res.description);
        }
        setAiNote(res.hazardNote);
        Alert.alert(
          '✅ Gemini Verified Civic Infrastructure',
          `Verified: ${res.detectedObject || res.category}\n\nCategory: ${res.category} (${res.severity} Severity)\n${res.hazardNote}`,
          [{ text: 'OK' }]
        );
      }
    } catch (err) {
      console.warn('AI audit error:', err);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handlePickImage = async (fromCamera: boolean) => {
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
          setAiNote('Video evidence attached. Keep the camera steady and show the hazard clearly.');
        } else {
          setMediaType('image');
          setMediaDurationSeconds(null);
          setImageUri(asset.uri);
          const b64 = asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : null;
          setImageBase64(b64);
          runImageAudit(asset.uri, b64);
        }
      }
    } catch (err) {
      console.warn('Image picker error:', err);
      Alert.alert('Image Error', 'Could not access camera or library.');
    }
  };

  const handleDetectLocation = async () => {
    setIsLocating(true);
    try {
      const loc = await getCurrentUserLocation();
      setLatitude(loc.latitude);
      setLongitude(loc.longitude);
      setAddress(loc.address);
      Alert.alert('Location Pinned', `GPS: ${loc.latitude.toFixed(4)}, ${loc.longitude.toFixed(4)}\n${loc.address}`);
    } catch (err) {
      Alert.alert('GPS Error', 'Failed to retrieve current location.');
    } finally {
      setIsLocating(false);
    }
  };

  const handleAiScan = async () => {
    if (imageUri) {
      runImageAudit(imageUri, imageBase64);
      return;
    }
    setIsAnalyzing(true);
    try {
      const res: AIAnalysisResult = await analyzeIssueWithGemini(
        description || title,
        imageBase64 || undefined
      );

      if (!res.isValidCivicIssue) {
        Alert.alert(
          '❌ Non-Civic Issue',
          `${res.rejectionReason || 'The entered description does not depict a valid civic electrical issue.'}\n\nPlease report streetlights, wires, or transformers.`
        );
        return;
      }

      if (CATEGORIES.includes(res.category as any)) {
        setCategory(res.category as any);
      }
      setSeverity(res.severity);
      if (!title) {
        setTitle(res.title);
      }
      if (!description) {
        setDescription(res.description);
      }
      setAiNote(res.hazardNote);
      Alert.alert(
        '✅ Gemini AI Triage Complete',
        `Classified: ${res.category} (${res.severity})\n${res.hazardNote}`
      );
    } catch (err) {
      Alert.alert('AI Scan', 'Completed with heuristic rules.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSubmit = async () => {
    if (isAnalyzing) {
      Alert.alert('AI Verification in Progress', 'Please wait until Gemini finishes analyzing your photo.');
      return;
    }

    if (imageUri && imageValid === false) {
      Alert.alert(
        'Invalid Photo Evidence',
        'Gemini AI rejected this photo as non-civic. Please take a clear photo of the streetlight, pole, or electrical hazard before submitting.'
      );
      return;
    }

    if (!title.trim()) {
      Alert.alert('Missing Field', 'Please enter a short title for the issue.');
      return;
    }

    setIsSubmitting(true);
    try {
      const jurisdiction: Issue['jurisdiction'] =
        category === 'Sparking Wire' ||
        category === 'Exposed Wiring' ||
        category === 'Transformer Hazard'
          ? 'KEB'
          : 'BBMP';

      let evidenceUrl = imageUri || undefined;
      if (mediaUri) {
        evidenceUrl = await uploadIssueMedia(mediaUri, mediaType || 'image', clerkToken);
      }
      if (!evidenceUrl) evidenceUrl = mediaUri || imageUri || undefined;

      const created = await createIssue(
        {
          title: title.trim(),
          category,
          description: description.trim() || 'Citizen reported streetlight / electrical concern.',
          severity,
          status: 'Pending',
          jurisdiction,
          latitude,
          longitude,
          address,
          pole_number: poleNumber.trim() || undefined,
          image_url: evidenceUrl,
          media_url: evidenceUrl,
          media_type: mediaType || (evidenceUrl ? 'image' : undefined),
          media_duration_seconds: mediaDurationSeconds || undefined,
          user_id: user?.id || 'citizen_guest',
          user_name: user?.fullName || 'Citizen Reporter',
          user_email: user?.primaryEmailAddress?.emailAddress || 'citizen@nammabelaku.org',
          ai_analysis: aiNote
            ? {
                hazardNote: aiNote,
                detectedAt: new Date().toISOString(),
              }
            : undefined,
        },
        clerkToken
      );

      onIssueCreated(created);
      Alert.alert(
        'Report Submitted Successfully',
        `Ticket #${created.id.substring(0, 10).toUpperCase()} has been forwarded to BESCOM Ward Lineman.`,
        [{ text: 'OK', onPress: onClose }]
      );
    } catch (err) {
      Alert.alert('Submission Error', 'Failed to save issue. Please retry.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false}>
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        {/* Modal Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <X size={22} color={Colors.slate700} />
          </TouchableOpacity>
          <View style={styles.headerTitleWrap}>
            <Text style={styles.headerTitle}>Report Electrical Issue</Text>
            <Text style={styles.headerSubtitle}>BESCOM & BBMP Civic Dispatch</Text>
          </View>
          <View style={{ width: 36 }} />
        </View>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 20 : 0}
          style={{ flex: 1 }}
        >
          <ScrollView
            style={styles.content}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets={true}
            showsVerticalScrollIndicator={false}
          >
          {/* AI Scanner Banner */}
          <View style={styles.aiCard}>
            <View style={styles.aiLeft}>
              <View style={styles.sparkleIconWrap}>
                <Sparkles size={18} color={Colors.amber600} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.aiTitle}>Gemini AI Hazard Triage</Text>
                <Text style={styles.aiSubtitle}>
                  Auto-classifies electrical hazard, severity & repair notes
                </Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.aiBtn}
              onPress={handleAiScan}
              disabled={isAnalyzing}
              activeOpacity={0.8}
            >
              {isAnalyzing ? (
                <ActivityIndicator size="small" color={Colors.white} />
              ) : (
                <Text style={styles.aiBtnText}>AI Scan</Text>
              )}
            </TouchableOpacity>
          </View>

          {aiNote ? (
            <View style={styles.aiNoticeBox}>
              <AlertTriangle size={16} color={Colors.amber700} />
              <Text style={styles.aiNoticeText}>{aiNote}</Text>
            </View>
          ) : null}

          {/* Photo Section */}
          <Text style={styles.sectionLabel}>PHOTO / VIDEO EVIDENCE (MAX 30 SEC)</Text>
          {mediaUri ? (
            <View style={styles.imagePreviewWrap}>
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
                <View style={styles.verifiedPill}>
                  <Check size={13} color={Colors.white} />
                  <Text style={styles.verifiedPillText}>
                    Gemini Verified: {imageDetectedSubject || category}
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
              <View style={styles.photoActionsRow}>
                <TouchableOpacity
                  style={styles.photoBtn}
                  onPress={() => handlePickImage(true)}
                  disabled={isAnalyzing}
                >
                  <Camera size={20} color={Colors.blue600} />
                  <Text style={styles.photoBtnText}>Camera: Photo / Video</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.photoBtn}
                  onPress={() => handlePickImage(false)}
                  disabled={isAnalyzing}
                >
                  <ImageIcon size={20} color={Colors.blue600} />
                  <Text style={styles.photoBtnText}>Gallery: Photo / Video</Text>
                </TouchableOpacity>
              </View>

              {imageRejectReason ? (
                <View style={styles.rejectionNoticeBox}>
                  <AlertTriangle size={16} color={Colors.rose600} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rejectionTitle}>Previous Image Rejected by Gemini</Text>
                    <Text style={styles.rejectionText}>{imageRejectReason}</Text>
                  </View>
                </View>
              ) : null}
            </View>
          )}

          {/* Issue Category Chips */}
          <Text style={styles.sectionLabel}>ISSUE CATEGORY</Text>
          <View style={styles.categoryGrid}>
            {CATEGORIES.map((cat) => {
              const selected = category === cat;
              return (
                <TouchableOpacity
                  key={cat}
                  style={[
                    styles.catChip,
                    selected && styles.catChipSelected,
                  ]}
                  onPress={() => setCategory(cat)}
                >
                  <Text
                    style={[
                      styles.catChipText,
                      selected && styles.catChipTextSelected,
                    ]}
                  >
                    {cat}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Hazard Severity */}
          <Text style={styles.sectionLabel}>SEVERITY LEVEL</Text>
          <View style={styles.severityRow}>
            {(['Low', 'Medium', 'High', 'Critical'] as const).map((sev) => {
              const selected = severity === sev;
              const isCrit = sev === 'Critical';
              return (
                <TouchableOpacity
                  key={sev}
                  style={[
                    styles.sevBtn,
                    selected &&
                      (isCrit
                        ? styles.sevBtnCriticalSelected
                        : styles.sevBtnSelected),
                  ]}
                  onPress={() => setSeverity(sev)}
                >
                  <Text
                    style={[
                      styles.sevBtnText,
                      selected && styles.sevBtnTextSelected,
                    ]}
                  >
                    {sev}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Location Picker */}
          <Text style={styles.sectionLabel}>INCIDENT LOCATION</Text>
          <View style={styles.locationCard}>
            <View style={styles.locationHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                <MapPin size={18} color={Colors.amber600} />
                <Text style={styles.locationTitle}>GPS Geotag</Text>
              </View>
              <TouchableOpacity
                style={styles.gpsDetectBtn}
                onPress={handleDetectLocation}
                disabled={isLocating}
              >
                {isLocating ? (
                  <ActivityIndicator size="small" color={Colors.blue600} />
                ) : (
                  <Text style={styles.gpsDetectText}>Detect Current GPS</Text>
                )}
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.addressInput}
              value={address}
              onChangeText={setAddress}
              placeholder="Street name, cross, landmark..."
              multiline
            />
          </View>

          {/* Pole ID */}
          <Text style={styles.sectionLabel}>STREETLIGHT POLE NUMBER (IF VISIBLE)</Text>
          <TextInput
            style={styles.input}
            value={poleNumber}
            onChangeText={setPoleNumber}
            placeholder="e.g. BESCOM-IND-409 or BBMP-12"
          />

          {/* Title */}
          <Text style={styles.sectionLabel}>ISSUE TITLE *</Text>
          <TextInput
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            placeholder="Brief issue summary (e.g. Streetlight out on 2nd cross)"
          />

          {/* Description */}
          <Text style={styles.sectionLabel}>DETAILED DESCRIPTION</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={description}
            onChangeText={setDescription}
            placeholder="Describe the condition, sparking, safety risks, or dark spot..."
            multiline
            numberOfLines={4}
          />

          {/* Submit Button */}
          <TouchableOpacity
            style={styles.submitBtn}
            onPress={handleSubmit}
            disabled={isSubmitting}
            activeOpacity={0.85}
          >
            {isSubmitting ? (
              <ActivityIndicator color={Colors.white} />
            ) : (
              <View style={styles.submitBtnInner}>
                <Check size={20} color={Colors.white} />
                <Text style={styles.submitBtnText}>Submit Civic Ticket to BESCOM</Text>
              </View>
            )}
          </TouchableOpacity>
        </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.slate50,
  },
  header: {
    backgroundColor: Colors.white,
    paddingTop: 18,
    paddingBottom: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: Colors.slate200,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.slate100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleWrap: {
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.slate900,
  },
  headerSubtitle: {
    fontSize: 11,
    color: Colors.slate500,
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 220,
    flexGrow: 1,
  },
  aiCard: {
    backgroundColor: Colors.amber50,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: Colors.amber200,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  aiLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    marginRight: 8,
  },
  sparkleIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.amber100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.amber700,
  },
  aiSubtitle: {
    fontSize: 11,
    color: Colors.slate600,
  },
  aiBtn: {
    backgroundColor: Colors.amber600,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  aiBtnText: {
    color: Colors.white,
    fontWeight: '800',
    fontSize: 12,
  },
  aiNoticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.rose50,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.rose100,
    marginBottom: 14,
  },
  aiNoticeText: {
    fontSize: 12,
    color: Colors.rose600,
    fontWeight: '600',
    flex: 1,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.slate500,
    letterSpacing: 0.5,
    marginTop: 14,
    marginBottom: 6,
  },
  photoActionsRow: {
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
    backgroundColor: 'rgba(0,0,0,0.65)',
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifiedPill: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    backgroundColor: 'rgba(5, 150, 105, 0.92)',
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
  verifiedPillText: {
    color: Colors.white,
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
  rejectionNoticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: Colors.rose50,
    borderWidth: 1,
    borderColor: Colors.rose200,
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
  },
  rejectionTitle: {
    color: Colors.rose700,
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 2,
  },
  rejectionText: {
    color: Colors.rose600,
    fontSize: 11,
    lineHeight: 16,
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  catChip: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.slate300,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
  },
  catChipSelected: {
    backgroundColor: Colors.amber500,
    borderColor: Colors.amber600,
  },
  catChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.slate700,
  },
  catChipTextSelected: {
    color: Colors.white,
    fontWeight: '800',
  },
  severityRow: {
    flexDirection: 'row',
    gap: 8,
  },
  sevBtn: {
    flex: 1,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.slate300,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  sevBtnSelected: {
    backgroundColor: Colors.blue600,
    borderColor: Colors.blue700,
  },
  sevBtnCriticalSelected: {
    backgroundColor: Colors.rose600,
    borderColor: Colors.rose700,
  },
  sevBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.slate700,
  },
  sevBtnTextSelected: {
    color: Colors.white,
    fontWeight: '800',
  },
  locationCard: {
    backgroundColor: Colors.white,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.slate200,
  },
  locationHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  locationTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.slate800,
  },
  gpsDetectBtn: {
    backgroundColor: Colors.blue50,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.blue200,
  },
  gpsDetectText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.blue700,
  },
  addressInput: {
    fontSize: 13,
    color: Colors.slate800,
    paddingVertical: 4,
  },
  input: {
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
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
    shadowColor: Colors.amber600,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 4,
  },
  submitBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  submitBtnText: {
    color: Colors.white,
    fontWeight: '800',
    fontSize: 15,
  },
});
