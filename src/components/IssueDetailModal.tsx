import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  ScrollView,
  TouchableOpacity,
  Image,
  Linking,
  Platform,
} from 'react-native';
import { showAlert } from '../utils/alert';

const Alert = { alert: showAlert };
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '../theme/colors';
import {
  Issue,
  updateIssueStatus,
  isIssueEscalated,
  getIssueAgeDays,
  getEscalationAuthority,
} from '../services/issuesService';
import {
  X,
  MapPin,
  Clock,
  User,
  Hash,
  ShieldAlert,
  CheckCircle2,
  Wrench,
  Navigation,
  ExternalLink,
  AlertTriangle,
  Compass,
  Check,
  Camera,
} from 'lucide-react-native';

interface IssueDetailModalProps {
  issue: Issue | null;
  visible: boolean;
  onClose: () => void;
  onStatusUpdated: (id: string, newStatus: Issue['status']) => void;
  clerkToken?: string | null;
}

export const IssueDetailModal: React.FC<IssueDetailModalProps> = ({
  issue,
  visible,
  onClose,
  onStatusUpdated,
  clerkToken,
}) => {
  if (!issue) return null;

  const isEscalated = isIssueEscalated(issue);
  const ageDays = getIssueAgeDays(issue.created_at);

  const handleOpenMapNavigation = () => {
    const lat = issue.latitude;
    const lon = issue.longitude;
    const label = encodeURIComponent(issue.title || 'Streetlight Hazard');

    const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}&travelmode=driving`;
    const geoUrl =
      Platform.OS === 'android'
        ? `geo:${lat},${lon}?q=${lat},${lon}(${label})`
        : `maps://?q=${label}&ll=${lat},${lon}`;

    Linking.canOpenURL(geoUrl)
      .then((supported) => {
        if (supported) {
          Linking.openURL(geoUrl);
        } else {
          Linking.openURL(googleMapsUrl);
        }
      })
      .catch(() => {
        Linking.openURL(googleMapsUrl);
      });
  };

  const handleMarkRestored = async () => {
    await updateIssueStatus(issue.id, 'Restored', undefined, clerkToken);
    onStatusUpdated(issue.id, 'Restored');
    Alert.alert('Status Updated', 'Ticket marked as Restored & Safe. Sent to citizen for confirmation.');
  };

  const handleCitizenAccept = async () => {
    await updateIssueStatus(issue.id, 'Resolved', { citizenConfirmed: true }, clerkToken);
    onStatusUpdated(issue.id, 'Resolved');
    Alert.alert('Resolution Confirmed', 'You have accepted the repair and closed this ticket.');
  };

  const handleCitizenReopen = async () => {
    await updateIssueStatus(issue.id, 'In Progress', { remarks: 'Citizen rejected repair' }, clerkToken);
    onStatusUpdated(issue.id, 'In Progress');
    Alert.alert('Ticket Reopened', 'Sent back to maintenance gang for further repair.');
  };

  const steps = [
    {
      title: '1. Citizen Reported',
      desc: `Logged with live GPS (${issue.latitude.toFixed(4)}, ${issue.longitude.toFixed(4)})`,
      done: true,
    },
    {
      title: '2. Lineman Assigned & Dispatched',
      desc: issue.assigned_officer
        ? `Assigned to: ${issue.assigned_officer}`
        : 'Assigned to jurisdictional crew',
      done: issue.status === 'In Progress' || issue.status === 'Restored' || issue.status === 'Resolved',
    },
    {
      title: '3. Restored & Safe (Officer Certified)',
      desc: issue.restored_by
        ? `Restored by: ${issue.restored_by}`
        : 'Fixture / wiring repaired and tested safe',
      done: issue.status === 'Restored' || issue.status === 'Resolved',
    },
    {
      title: '4. Citizen Accepted & Verified Safe',
      desc: issue.citizen_confirmed
        ? 'Citizen verified and closed ticket'
        : issue.status === 'Restored'
        ? 'Awaiting citizen final acceptance'
        : 'Pending restoration completion',
      done: issue.status === 'Resolved',
    },
  ];

  return (
    <Modal visible={visible} animationType="slide" transparent={false}>
      <SafeAreaView
        style={[styles.container, { width: '100%', maxWidth: 760, alignSelf: 'center' }]}
        edges={['top', 'bottom']}
      >
        {/* Top Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <X size={22} color={Colors.slate700} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Ticket Details & Resolution</Text>
          <View style={{ width: 36 }} />
        </View>

        <ScrollView style={styles.content} contentContainerStyle={styles.scrollContent}>
          {/* Escalation High-Priority Alert */}
          {isEscalated ? (
            <View style={styles.escalationCard}>
              <AlertTriangle size={20} color={Colors.white} />
              <View style={{ flex: 1 }}>
                <Text style={styles.escalationTitle}>
                  🚨 ESCALATED TO HIGHER AUTHORITY (7-Day SLA Breached)
                </Text>
                <Text style={styles.escalationSubtitle}>
                  Reported {ageDays} days ago without closure. Referred to {getEscalationAuthority(issue.jurisdiction)} for immediate audit and action.
                </Text>
              </View>
            </View>
          ) : null}

          {/* Photo or video evidence */}
          {issue.media_type === 'video' || issue.image_url?.match(/\.(mp4|mov|webm)(?:$|\?)/i) ? (
            <TouchableOpacity
              style={[styles.image, { backgroundColor: Colors.slate900, justifyContent: 'center', alignItems: 'center' }]}
              onPress={() => {
                const url = issue.media_url || issue.image_url;
                if (url) Linking.openURL(url);
              }}
            >
              <Camera size={38} color={Colors.white} />
              <Text style={{ color: Colors.white, marginTop: 8, fontWeight: '800' }}>
                Play video evidence
              </Text>
              {issue.media_duration_seconds ? (
                <Text style={{ color: Colors.slate300, marginTop: 4, fontSize: 12 }}>
                  Duration: {issue.media_duration_seconds}s
                </Text>
              ) : null}
            </TouchableOpacity>
          ) : issue.image_url || issue.media_url ? (
            <Image source={{ uri: issue.media_url || issue.image_url }} style={styles.image} />
          ) : null}

          <View style={styles.metaCard}>
            <View style={styles.badgeRow}>
              <View style={styles.categoryBadge}>
                <Text style={styles.categoryText}>{issue.category}</Text>
              </View>

              <View
                style={[
                  styles.statusBadge,
                  issue.status === 'Resolved' && styles.statusResolved,
                  issue.status === 'Restored' && styles.statusRestored,
                  issue.status === 'In Progress' && styles.statusInProgress,
                ]}
              >
                <Text
                  style={[
                    styles.statusText,
                    issue.status === 'Resolved' && styles.statusTextResolved,
                    issue.status === 'Restored' && styles.statusTextRestored,
                    issue.status === 'In Progress' && styles.statusTextInProgress,
                  ]}
                >
                  {issue.status === 'Restored' ? 'Restored (Awaiting Acceptance)' : issue.status}
                </Text>
              </View>
            </View>

            <Text style={styles.title}>{issue.title}</Text>
            <Text style={styles.desc}>{issue.description}</Text>

            {/* Live GPS & Map Route Box */}
            <View style={styles.mapCard}>
              <View style={styles.mapCardHeader}>
                <View style={styles.mapHeaderLeft}>
                  <Compass size={16} color={Colors.blue600} />
                  <Text style={styles.mapHeaderTitle}>Live GPS Location & Coordinates</Text>
                </View>
                <View style={styles.coordPill}>
                  <Text style={styles.coordText}>
                    {issue.latitude.toFixed(5)}, {issue.longitude.toFixed(5)}
                  </Text>
                </View>
              </View>

              <View style={styles.addressRow}>
                <MapPin size={15} color={Colors.amber600} />
                <Text style={styles.addressText}>{issue.address}</Text>
              </View>

              {/* Requirement 4: Map button for officer & citizen navigation */}
              <TouchableOpacity
                style={styles.navigateBtn}
                onPress={handleOpenMapNavigation}
                activeOpacity={0.85}
              >
                <Navigation size={15} color={Colors.white} />
                <Text style={styles.navigateBtnText}>Open Route in Google Maps</Text>
                <ExternalLink size={13} color="rgba(255,255,255,0.8)" />
              </TouchableOpacity>
            </View>

            {/* Info Grid */}
            <View style={styles.infoGrid}>
              {issue.pole_number ? (
                <View style={styles.infoItem}>
                  <Hash size={16} color={Colors.blue600} />
                  <Text style={styles.infoLabel}>Pole Number</Text>
                  <Text style={styles.infoValue}>{issue.pole_number}</Text>
                </View>
              ) : null}

              <View style={styles.infoItem}>
                <User size={16} color={Colors.slate600} />
                <Text style={styles.infoLabel}>Reported By</Text>
                <Text style={styles.infoValue}>
                  {issue.user_name || 'Citizen Reporter'}
                </Text>
              </View>

              <View style={styles.infoItem}>
                <Clock size={16} color={Colors.slate600} />
                <Text style={styles.infoLabel}>Date Reported</Text>
                <Text style={styles.infoValue}>
                  {new Date(issue.created_at).toLocaleString()}
                </Text>
              </View>
            </View>
          </View>

          {/* AI Analysis Note */}
          {issue.ai_analysis?.hazardNote ? (
            <View style={styles.aiBox}>
              <View style={styles.aiBoxHeader}>
                <ShieldAlert size={18} color={Colors.amber700} />
                <Text style={styles.aiBoxTitle}>Gemini AI Safety Advisory</Text>
              </View>
              <Text style={styles.aiBoxText}>{issue.ai_analysis.hazardNote}</Text>
            </View>
          ) : null}

          {/* 4-Step Resolution Stepper */}
          <Text style={styles.sectionHeader}>RESOLUTION WORKFLOW (TWO-STEP ACCEPTANCE)</Text>
          <View style={styles.timeline}>
            {steps.map((step, idx) => (
              <View key={step.title} style={styles.timelineItem}>
                <View style={styles.timelineLeft}>
                  <View
                    style={[
                      styles.timelineDot,
                      step.done && styles.timelineDotDone,
                    ]}
                  >
                    {step.done ? (
                      <CheckCircle2 size={16} color={Colors.white} />
                    ) : (
                      <Clock size={14} color={Colors.slate400} />
                    )}
                  </View>
                  {idx < steps.length - 1 && (
                    <View
                      style={[
                        styles.timelineLine,
                        step.done && styles.timelineLineDone,
                      ]}
                    />
                  )}
                </View>
                <View style={styles.timelineContent}>
                  <Text
                    style={[
                      styles.stepTitle,
                      step.done && styles.stepTitleDone,
                    ]}
                  >
                    {step.title}
                  </Text>
                  <Text style={styles.stepDesc}>{step.desc}</Text>
                </View>
              </View>
            ))}
          </View>

          {/* Actions depending on issue status */}
          {issue.status !== 'Resolved' && issue.status !== 'Restored' ? (
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={handleMarkRestored}
              activeOpacity={0.8}
            >
              <CheckCircle2 size={18} color={Colors.white} />
              <Text style={styles.actionBtnText}>
                Officer: Mark Restored & Safe
              </Text>
            </TouchableOpacity>
          ) : issue.status === 'Restored' ? (
            <View style={styles.acceptanceSection}>
              <Text style={styles.acceptanceTitle}>
                Citizen Verification Required: Has this defect been fixed?
              </Text>
              <View style={styles.acceptanceButtons}>
                <TouchableOpacity
                  style={styles.acceptBtn}
                  onPress={handleCitizenAccept}
                >
                  <Check size={16} color={Colors.white} />
                  <Text style={styles.acceptBtnText}>Confirm Fixed & Close</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.reopenBtn}
                  onPress={handleCitizenReopen}
                >
                  <X size={16} color={Colors.rose700} />
                  <Text style={styles.reopenBtnText}>Reopen / Still Broken</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={styles.resolvedNotice}>
              <CheckCircle2 size={18} color={Colors.emerald700} />
              <Text style={styles.resolvedNoticeText}>
                This ticket is completed, verified safe, and accepted by citizen.
              </Text>
            </View>
          )}
        </ScrollView>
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
    padding: 6,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.slate900,
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 50,
  },
  escalationCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: Colors.rose600,
    padding: 12,
    borderRadius: 12,
    marginBottom: 14,
  },
  escalationTitle: {
    color: Colors.white,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  escalationSubtitle: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 11,
    marginTop: 2,
    lineHeight: 16,
  },
  image: {
    width: '100%',
    height: 220,
    borderRadius: 14,
    marginBottom: 14,
  },
  metaCard: {
    backgroundColor: Colors.white,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.slate200,
    marginBottom: 14,
  },
  badgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  categoryBadge: {
    backgroundColor: Colors.slate100,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  categoryText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.slate800,
  },
  statusBadge: {
    backgroundColor: Colors.amber50,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: Colors.amber200,
  },
  statusRestored: {
    backgroundColor: Colors.amber100,
    borderColor: Colors.amber400,
  },
  statusResolved: {
    backgroundColor: Colors.emerald50,
    borderColor: Colors.emerald200,
  },
  statusInProgress: {
    backgroundColor: Colors.blue50,
    borderColor: Colors.blue200,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.amber700,
  },
  statusTextRestored: {
    color: Colors.amber900,
  },
  statusTextResolved: {
    color: Colors.emerald700,
  },
  statusTextInProgress: {
    color: Colors.blue700,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.slate900,
    marginBottom: 6,
  },
  desc: {
    fontSize: 13,
    color: Colors.slate600,
    lineHeight: 19,
    marginBottom: 14,
  },
  mapCard: {
    backgroundColor: Colors.slate50,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.slate200,
    marginBottom: 14,
  },
  mapCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  mapHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  mapHeaderTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.slate800,
  },
  coordPill: {
    backgroundColor: Colors.slate200,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  coordText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.slate700,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  addressText: {
    fontSize: 12,
    color: Colors.slate600,
    flex: 1,
  },
  navigateBtn: {
    backgroundColor: Colors.blue600,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 8,
  },
  navigateBtnText: {
    color: Colors.white,
    fontSize: 12,
    fontWeight: '700',
  },
  infoGrid: {
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.slate100,
    paddingTop: 10,
  },
  infoItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  infoLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.slate500,
    width: 90,
  },
  infoValue: {
    fontSize: 12,
    color: Colors.slate800,
    flex: 1,
  },
  aiBox: {
    backgroundColor: Colors.amber50,
    borderWidth: 1,
    borderColor: Colors.amber200,
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  aiBoxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  aiBoxTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.amber800,
  },
  aiBoxText: {
    fontSize: 12,
    color: Colors.amber900,
    lineHeight: 17,
  },
  sectionHeader: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.slate500,
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  timeline: {
    backgroundColor: Colors.white,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.slate200,
    marginBottom: 16,
  },
  timelineItem: {
    flexDirection: 'row',
    minHeight: 52,
  },
  timelineLeft: {
    alignItems: 'center',
    width: 28,
  },
  timelineDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.slate200,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  timelineDotDone: {
    backgroundColor: Colors.emerald600,
  },
  timelineLine: {
    width: 2,
    flex: 1,
    backgroundColor: Colors.slate200,
    marginVertical: 2,
  },
  timelineLineDone: {
    backgroundColor: Colors.emerald600,
  },
  timelineContent: {
    flex: 1,
    paddingLeft: 10,
    paddingBottom: 14,
  },
  stepTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.slate500,
  },
  stepTitleDone: {
    color: Colors.slate900,
  },
  stepDesc: {
    fontSize: 11,
    color: Colors.slate400,
    marginTop: 2,
  },
  actionBtn: {
    backgroundColor: Colors.emerald600,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
    shadowColor: Colors.emerald600,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
    elevation: 3,
  },
  actionBtnText: {
    color: Colors.white,
    fontSize: 14,
    fontWeight: '700',
  },
  acceptanceSection: {
    backgroundColor: Colors.amber50,
    borderWidth: 1,
    borderColor: Colors.amber300,
    borderRadius: 12,
    padding: 14,
  },
  acceptanceTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.amber900,
    marginBottom: 10,
    textAlign: 'center',
  },
  acceptanceButtons: {
    flexDirection: 'row',
    gap: 10,
  },
  acceptBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.emerald600,
    paddingVertical: 10,
    borderRadius: 8,
  },
  acceptBtnText: {
    color: Colors.white,
    fontSize: 12,
    fontWeight: '700',
  },
  reopenBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.rose300,
    paddingVertical: 10,
    borderRadius: 8,
  },
  reopenBtnText: {
    color: Colors.rose700,
    fontSize: 12,
    fontWeight: '700',
  },
  resolvedNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.emerald50,
    borderWidth: 1,
    borderColor: Colors.emerald200,
    padding: 12,
    borderRadius: 10,
  },
  resolvedNoticeText: {
    color: Colors.emerald800,
    fontSize: 12,
    fontWeight: '700',
    flex: 1,
  },
});
