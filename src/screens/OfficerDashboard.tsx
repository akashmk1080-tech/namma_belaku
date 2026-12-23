import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ScrollView,
  Linking,
  Platform,
  Image,
} from 'react-native';
import { showAlert } from '../utils/alert';
import { useResponsive } from '../utils/responsive';

const Alert = { alert: showAlert };
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '../theme/colors';
import {
  Issue,
  UserRole,
  fetchIssues,
  updateIssueStatus,
  claimIssueJurisdiction,
  computeHaversineDistance,
  isIssueEscalated,
  getIssueAgeDays,
  getEscalationAuthority,
} from '../services/issuesService';
import { supabase } from '../lib/supabaseClient';
import { getCurrentUserLocation } from '../services/location';
import { IssueDetailModal } from '../components/IssueDetailModal';
import { useTheme } from '../theme/ThemeContext';
import { ThemeToggleBtn } from '../components/ThemeToggleBtn';
import { LanguageToggleBtn } from '../components/LanguageToggleBtn';
import { useLanguage } from '../i18n/LanguageContext';
import { FloatingTabBar, MainTabType } from '../components/FloatingTabBar';
import { ServicesScreen } from './ServicesScreen';
import { AccountScreen } from './AccountScreen';
import { OfficerRadarScanner } from '../components/OfficerRadarScanner';
import {
  Building2,
  Zap,
  MapPin,
  Clock,
  ShieldAlert,
  CheckCircle2,
  Navigation,
  Sliders,
  LogOut,
  ArrowRight,
  Flame,
  AlertTriangle,
  ExternalLink,
  Compass,
  Camera,
} from 'lucide-react-native';

interface OfficerDashboardProps {
  user: {
    id: string;
    fullName: string;
    primaryEmailAddress?: { emailAddress: string } | null;
    role: UserRole;
    ward: string;
    department?: string;
  };
  onSignOut: () => void;
  clerkToken?: string | null;
}

const RADIUS_OPTIONS = [2, 5, 10, 25, 50, 0];

export const OfficerDashboard: React.FC<OfficerDashboardProps> = ({
  user,
  onSignOut,
  clerkToken,
}) => {
  // Officer live GPS location (defaults to Central Bengaluru until acquired)
  const [officerLat, setOfficerLat] = useState(12.9784);
  const [officerLon, setOfficerLon] = useState(77.6408);
  const [isGpsLive, setIsGpsLive] = useState(false);

  useEffect(() => {
    getCurrentUserLocation()
      .then((loc) => {
        setOfficerLat(loc.latitude);
        setOfficerLon(loc.longitude);
        setIsGpsLive(true);
      })
      .catch(() => {});
  }, []);

  const { isDark, colors } = useTheme();
  const { t } = useLanguage();
  const { isDesktop } = useResponsive();
  const [activeTab, setActiveTab] = useState<MainTabType>('HOME');

  const [issues, setIssues] = useState<Issue[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [maxRadiusKm, setMaxRadiusKm] = useState<number>(0);
  const [jurisdictionFilter, setJurisdictionFilter] = useState<
    'ALL' | 'MY_JURISDICTION' | 'UNASSIGNED' | 'ESCALATED'
  >('ALL');

  const [selectedIssue, setSelectedIssue] = useState<Issue | null>(null);
  const [detailModalVisible, setDetailModalVisible] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const data = await fetchIssues(clerkToken);
      setIssues(data);
    } catch (err) {
      console.warn('Officer data load error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [clerkToken]);

  useEffect(() => {
    loadData();

    const channel = supabase
      .channel('officer_reports_realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reports' },
        () => {
          loadData();
        }
      )
      .subscribe();

    return () => {
      channel.unsubscribe();
    };
  }, [loadData]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const handleClaim = async (issueId: string, jurisdiction: 'BBMP' | 'KEB') => {
    await claimIssueJurisdiction(issueId, jurisdiction, user.fullName, clerkToken);
    setIssues((prev) =>
      prev.map((i) =>
        i.id === issueId
          ? {
              ...i,
              jurisdiction,
              assigned_officer: `${user.fullName} (${jurisdiction})`,
              status: i.status === 'Pending' ? 'In Progress' : i.status,
            }
          : i
      )
    );
    Alert.alert(
      'Work Order Claimed',
      `Complaint assigned to ${jurisdiction} jurisdiction under ${user.fullName}. Status moved to In Progress.`
    );
  };

  // Requirement 4: Officer marks "Restored & Safe" -> awaiting citizen acceptance
  const handleMarkRestoredAndSafe = async (issueId: string) => {
    await updateIssueStatus(
      issueId,
      'Restored',
      { officerName: user.fullName, remarks: 'Repairs completed by duty crew. Awaiting citizen confirmation.' },
      clerkToken
    );
    setIssues((prev) =>
      prev.map((i) =>
        i.id === issueId
          ? {
              ...i,
              status: 'Restored',
              restored_by: user.fullName,
              restored_at: new Date().toISOString(),
            }
          : i
      )
    );
    Alert.alert(
      'Marked as Restored & Safe',
      'Complaint status is now Restored & Safe. Final verification request has been forwarded to the citizen.'
    );
  };

  const handleStatusChange = async (issueId: string, newStatus: Issue['status']) => {
    await updateIssueStatus(issueId, newStatus, undefined, clerkToken);
    setIssues((prev) =>
      prev.map((i) => (i.id === issueId ? { ...i, status: newStatus } : i))
    );
    if (selectedIssue && selectedIssue.id === issueId) {
      setSelectedIssue((prev) => (prev ? { ...prev, status: newStatus } : null));
    }
  };

  // Requirement 4: Map navigation to reach issue place
  const handleOpenMapNavigation = (item: Issue) => {
    const lat = item.latitude;
    const lon = item.longitude;
    const label = encodeURIComponent(item.title || 'Streetlight Hazard');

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

  const escalatedCount = issues.filter(isIssueEscalated).length;

  // Filter issues by radius & jurisdiction / escalation
  const filteredIssues = issues.filter((issue) => {
    const dist = computeHaversineDistance(
      officerLat,
      officerLon,
      issue.latitude,
      issue.longitude
    );

    if (maxRadiusKm > 0 && dist > maxRadiusKm) return false;

    if (jurisdictionFilter === 'ESCALATED') {
      return isIssueEscalated(issue);
    }
    if (jurisdictionFilter === 'MY_JURISDICTION' && issue.jurisdiction !== user.role) {
      return false;
    }
    if (jurisdictionFilter === 'UNASSIGNED' && issue.jurisdiction !== 'UNASSIGNED') {
      return false;
    }

    return true;
  });

  const isBBMP = user.role === 'BBMP';

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['top', 'bottom', 'left', 'right']}>
      {/* Officer Top Navigation Bar */}
      <View style={[styles.navBar, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <View style={styles.navLeft}>
          <View
            style={[
              styles.roleBadgeIcon,
              isBBMP ? styles.badgeBBMP : styles.badgeKEB,
            ]}
          >
            {isBBMP ? (
              <Building2 size={20} color={Colors.white} />
            ) : (
              <Zap size={20} color={Colors.white} />
            )}
          </View>
          <View style={styles.userTextWrap}>
            <View style={styles.officerNameRow}>
              <Text style={styles.officerName} numberOfLines={1}>{user.fullName}</Text>
              <View
                style={[
                  styles.rolePill,
                  isBBMP ? styles.rolePillBBMP : styles.rolePillKEB,
                ]}
              >
                <Text
                  style={[
                    styles.rolePillText,
                    isBBMP ? styles.rolePillTextBBMP : styles.rolePillTextKEB,
                  ]}
                >
                  {isBBMP ? 'BBMP' : 'KEB / BESCOM'}
                </Text>
              </View>
            </View>
            <Text style={styles.wardText} numberOfLines={1}>{user.ward || 'Bengaluru Central'}</Text>
          </View>
        </View>

        <View style={styles.navActions}>
          <LanguageToggleBtn />
          <ThemeToggleBtn />
        </View>
      </View>

      {/* Render based on active floating tab: HOME, TRACK, SERVICES, ACCOUNT */}
      {activeTab === 'SERVICES' ? (
        <ServicesScreen />
      ) : activeTab === 'ACCOUNT' ? (
        <AccountScreen user={user} onSignOut={onSignOut} />
      ) : (
        <FlatList
          key={isDesktop ? 'officer-2col' : 'officer-1col'}
          numColumns={isDesktop ? 2 : 1}
          columnWrapperStyle={isDesktop ? { gap: 16, paddingHorizontal: 16 } : undefined}
          data={
            activeTab === 'TRACK'
              ? filteredIssues.filter(
                  (i) =>
                    isIssueEscalated(i) ||
                    (i.assigned_officer && i.assigned_officer.includes(user.fullName))
                )
              : filteredIssues
          }
          keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[isBBMP ? Colors.blue600 : Colors.rose600]}
          />
        }
        ListHeaderComponent={
          <View style={styles.headerComponent}>
            {/* Jurisdiction Dispatch Summary Banner */}
            <View
              style={[
                styles.dispatchBanner,
                isBBMP ? styles.bannerBBMP : styles.bannerKEB,
              ]}
            >
              <View style={styles.bannerRow}>
                <View style={styles.bannerIconWrap}>
                  <ShieldAlert size={22} color={Colors.white} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.bannerTitle}>
                    {isBBMP
                      ? 'BBMP Streetlight & Pole Maintenance Portal'
                      : 'KEB / BESCOM High-Tension & Cable Dispatch'}
                  </Text>
                  <Text style={styles.bannerSubtitle}>
                    {isBBMP
                      ? 'Responsible for LED fixtures, luminaires, poles & brackets'
                      : 'Responsible for live cables, underground shorts & transformer sparks'}
                  </Text>
                </View>
              </View>
            </View>

            {/* Tactical Live Radar Scanner for BBMP & KEB Officers */}
            <OfficerRadarScanner
              officerLat={officerLat}
              officerLon={officerLon}
              isGpsLive={isGpsLive}
              maxRadiusKm={maxRadiusKm}
              onRadiusChange={(km) => setMaxRadiusKm(km)}
              radiusOptions={RADIUS_OPTIONS}
              issues={issues}
              userRole={user.role}
              onSelectIssue={(issue) => {
                setSelectedIssue(issue);
                setDetailModalVisible(true);
              }}
              isDark={isDark}
            />

            {/* Jurisdiction Filter Tabs */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.tabFilterRow}
            >
              <TouchableOpacity
                style={[
                  styles.tabFilter,
                  jurisdictionFilter === 'ALL' && styles.tabFilterActive,
                ]}
                onPress={() => setJurisdictionFilter('ALL')}
              >
                <Text
                  style={[
                    styles.tabFilterText,
                    jurisdictionFilter === 'ALL' && styles.tabFilterTextActive,
                  ]}
                >
                  {t('citizenFilterAll')} ({issues.length})
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.tabFilter,
                  jurisdictionFilter === 'MY_JURISDICTION' && styles.tabFilterActive,
                ]}
                onPress={() => setJurisdictionFilter('MY_JURISDICTION')}
              >
                <Text
                  style={[
                    styles.tabFilterText,
                    jurisdictionFilter === 'MY_JURISDICTION' && styles.tabFilterTextActive,
                  ]}
                >
                  My {user.role} ({issues.filter((i) => i.jurisdiction === user.role).length})
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.tabFilter,
                  jurisdictionFilter === 'UNASSIGNED' && styles.tabFilterActive,
                ]}
                onPress={() => setJurisdictionFilter('UNASSIGNED')}
              >
                <Text
                  style={[
                    styles.tabFilterText,
                    jurisdictionFilter === 'UNASSIGNED' && styles.tabFilterTextActive,
                  ]}
                >
                  Unclaimed
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.tabFilter,
                  jurisdictionFilter === 'ESCALATED' && styles.tabFilterActive,
                ]}
                onPress={() => setJurisdictionFilter('ESCALATED')}
              >
                <Text
                  style={[
                    styles.tabFilterText,
                    jurisdictionFilter === 'ESCALATED' && styles.tabFilterTextActive,
                    escalatedCount > 0 && { color: Colors.rose600, fontWeight: '800' },
                  ]}
                >
                  🚨 {t('officerEscalated')} ({escalatedCount})
                </Text>
              </TouchableOpacity>
            </ScrollView>

            <View style={styles.feedInfoRow}>
              <Text style={styles.feedCountText}>
                {filteredIssues.length} incident{filteredIssues.length === 1 ? '' : 's'} {maxRadiusKm > 0 ? `in ${maxRadiusKm}km patrol zone` : 'across all areas'}
              </Text>
            </View>
          </View>
        }
        renderItem={({ item }) => {
          const distanceKm = computeHaversineDistance(
            officerLat,
            officerLon,
            item.latitude,
            item.longitude
          );
          const isEscalated = isIssueEscalated(item);
          const ageDays = getIssueAgeDays(item.created_at);

          return (
            <View
              style={[
                styles.ticketCard,
                isDesktop && { flex: 1, marginHorizontal: 0 },
                isEscalated && styles.ticketCardEscalated,
                item.status === 'Restored' && styles.ticketCardRestored,
              ]}
            >
              {/* Escalation to Higher Officer Banner (Requirement 4) */}
              {isEscalated ? (
                <View style={styles.officerEscalationBanner}>
                  <AlertTriangle size={16} color={Colors.white} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.officerEscalationTitle}>
                      ESCALATED TO HIGHER OFFICER (7-Day SLA Breached)
                    </Text>
                    <Text style={styles.officerEscalationSub}>
                      Reported {ageDays} days ago. Referred to {getEscalationAuthority(item.jurisdiction)}.
                    </Text>
                  </View>
                </View>
              ) : null}

              <View style={styles.cardTop}>
                {/* Distance Badge with Haversine formula */}
                <View style={styles.distanceBadge}>
                  <Navigation size={12} color={Colors.blue700} />
                  <Text style={styles.distanceText}>{distanceKm} km away</Text>
                </View>

                {/* Jurisdiction Badge */}
                <View
                  style={[
                    styles.jurisdictionBadge,
                    item.jurisdiction === 'BBMP' && styles.jBBMP,
                    item.jurisdiction === 'KEB' && styles.jKEB,
                  ]}
                >
                  <Text
                    style={[
                      styles.jurisdictionText,
                      item.jurisdiction === 'BBMP' && styles.jTextBBMP,
                      item.jurisdiction === 'KEB' && styles.jTextKEB,
                    ]}
                  >
                    {item.jurisdiction === 'UNASSIGNED'
                      ? 'UNASSIGNED'
                      : `${item.jurisdiction} JURISDICTION`}
                  </Text>
                </View>

                {/* Status Dot */}
                <View
                  style={[
                    styles.statusPill,
                    item.status === 'Resolved' && styles.stResolved,
                    item.status === 'Restored' && styles.stRestored,
                    item.status === 'In Progress' && styles.stProgress,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusPillText,
                      item.status === 'Resolved' && styles.stResolvedText,
                      item.status === 'Restored' && styles.stRestoredText,
                      item.status === 'In Progress' && styles.stProgressText,
                    ]}
                  >
                    {item.status === 'Restored' ? 'Awaiting Citizen' : item.status}
                  </Text>
                </View>
              </View>

              <Text style={styles.ticketTitle}>{item.title}</Text>
              <Text style={styles.ticketDesc} numberOfLines={2}>
                {item.description}
              </Text>

              {/* Citizen Reported Defect Photo (Live Evidence) */}
              {item.image_url ? (
                <View style={styles.ticketPhotoWrap}>
                  <Image
                    source={{ uri: item.image_url }}
                    style={styles.ticketImage}
                    resizeMode="cover"
                  />
                  <View style={styles.ticketPhotoBadge}>
                    <Camera size={12} color={Colors.white} />
                    <Text style={styles.ticketPhotoBadgeText}>Citizen Evidence Photo</Text>
                  </View>
                </View>
              ) : null}

              {/* Requirement 4: Interactive Map Navigation Card inside Issue Card */}
              <View style={styles.mapNavCard}>
                <View style={styles.mapNavHeader}>
                  <View style={styles.mapNavLeft}>
                    <Compass size={15} color={Colors.blue600} />
                    <Text style={styles.mapNavTitle}>Live GPS Location & Navigation</Text>
                  </View>
                  <View style={styles.coordPill}>
                    <Text style={styles.coordText}>
                      {item.latitude.toFixed(4)}, {item.longitude.toFixed(4)}
                    </Text>
                  </View>
                </View>

                <View style={styles.ticketLocRow}>
                  <MapPin size={13} color={Colors.amber600} />
                  <Text style={styles.ticketAddress} numberOfLines={2}>
                    {item.address}
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.openMapBtn}
                  onPress={() => handleOpenMapNavigation(item)}
                  activeOpacity={0.85}
                >
                  <Navigation size={14} color={Colors.white} />
                  <Text style={styles.openMapBtnText}>Open Route in Google Maps</Text>
                  <ExternalLink size={13} color="rgba(255,255,255,0.8)" />
                </TouchableOpacity>
              </View>

              {item.assigned_officer ? (
                <View style={styles.assignedRow}>
                  <Text style={styles.assignedLabel}>Assigned: </Text>
                  <Text style={styles.assignedValue}>{item.assigned_officer}</Text>
                </View>
              ) : null}

              {/* Dual-Jurisdiction Claim Buttons */}
              <View style={styles.claimSection}>
                <Text style={styles.claimSectionTitle}>JURISDICTION WORK ORDERS:</Text>
                <View style={styles.claimButtonsRow}>
                  <TouchableOpacity
                    style={[
                      styles.claimBtn,
                      styles.claimBtnBBMP,
                      item.jurisdiction === 'BBMP' && styles.claimBtnActive,
                    ]}
                    onPress={() => handleClaim(item.id, 'BBMP')}
                    activeOpacity={0.8}
                  >
                    <Building2 size={14} color={Colors.blue700} />
                    <Text style={styles.claimBtnTextBBMP}>
                      {item.jurisdiction === 'BBMP' ? 'Claimed: BBMP' : 'Claim (BBMP Pole)'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.claimBtn,
                      styles.claimBtnKEB,
                      item.jurisdiction === 'KEB' && styles.claimBtnActive,
                    ]}
                    onPress={() => handleClaim(item.id, 'KEB')}
                    activeOpacity={0.8}
                  >
                    <Zap size={14} color={Colors.rose600} />
                    <Text style={styles.claimBtnTextKEB}>
                      {item.jurisdiction === 'KEB' ? 'Claimed: KEB' : 'Claim (KEB Cable)'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Two-step Acceptance / Status Actions */}
              <View style={styles.cardActionsRow}>
                {item.status !== 'Resolved' && item.status !== 'Restored' ? (
                  <TouchableOpacity
                    style={styles.resolveBtn}
                    onPress={() => handleMarkRestoredAndSafe(item.id)}
                  >
                    <CheckCircle2 size={15} color={Colors.white} />
                    <Text style={styles.resolveBtnText}>Mark Restored & Safe</Text>
                  </TouchableOpacity>
                ) : item.status === 'Restored' ? (
                  <View style={styles.awaitingCitizenBox}>
                    <CheckCircle2 size={14} color={Colors.amber700} />
                    <Text style={styles.awaitingCitizenText}>
                      Restored & Safe (Waiting for citizen to accept)
                    </Text>
                  </View>
                ) : (
                  <View style={styles.closedBox}>
                    <CheckCircle2 size={14} color={Colors.emerald700} />
                    <Text style={styles.closedText}>
                      Closed (Confirmed by citizen)
                    </Text>
                  </View>
                )}

                <TouchableOpacity
                  style={styles.viewDetailsBtn}
                  onPress={() => {
                    setSelectedIssue(item);
                    setDetailModalVisible(true);
                  }}
                >
                  <Text style={styles.viewDetailsText}>Full Timeline</Text>
                  <ArrowRight size={14} color={Colors.slate600} />
                </TouchableOpacity>
              </View>
            </View>
          );
        }}
        contentContainerStyle={[
          styles.listContent,
          { width: '100%', maxWidth: 1240, alignSelf: 'center' },
        ]}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <ShieldAlert size={44} color={Colors.slate400} />
            <Text style={styles.emptyTitle}>No Incidents in Patrol Area</Text>
            <Text style={styles.emptySubtitle}>
              There are currently no active defects within {maxRadiusKm} km. Real citizen reports will appear here automatically when submitted.
            </Text>
          </View>
        }
      />
      )}

      {/* Floating Glassmorphism Bottom Tab Bar */}
      <FloatingTabBar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        trackBadgeCount={issues.filter((i) => isIssueEscalated(i)).length}
      />

      <IssueDetailModal
        issue={selectedIssue}
        visible={detailModalVisible}
        onClose={() => setDetailModalVisible(false)}
        onStatusUpdated={handleStatusChange}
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
    paddingTop: 14,
    paddingBottom: 14,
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
  roleBadgeIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeBBMP: {
    backgroundColor: Colors.blue600,
  },
  badgeKEB: {
    backgroundColor: Colors.rose600,
  },
  officerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  officerName: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.slate900,
    maxWidth: '70%',
  },
  rolePill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  rolePillBBMP: {
    backgroundColor: Colors.blue50,
  },
  rolePillKEB: {
    backgroundColor: Colors.rose50,
  },
  rolePillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  rolePillTextBBMP: {
    color: Colors.blue700,
  },
  rolePillTextKEB: {
    color: Colors.rose600,
  },
  wardText: {
    fontSize: 11,
    color: Colors.slate500,
  },
  navActions: {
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
  headerComponent: {
    padding: 16,
    paddingBottom: 4,
  },
  dispatchBanner: {
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
  },
  bannerBBMP: {
    backgroundColor: Colors.blue700,
  },
  bannerKEB: {
    backgroundColor: Colors.rose700,
  },
  bannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  bannerIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerTitle: {
    color: Colors.white,
    fontWeight: '800',
    fontSize: 13,
  },
  bannerSubtitle: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 11,
    marginTop: 2,
  },
  radiusCard: {
    backgroundColor: Colors.white,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.slate200,
    marginBottom: 12,
  },
  radiusHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  radiusTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  radiusTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.slate800,
  },
  liveGpsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.emerald50,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  liveGpsDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.emerald500,
  },
  liveGpsText: {
    fontSize: 9,
    fontWeight: '800',
    color: Colors.emerald700,
  },
  radiusValueText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.blue700,
  },
  radiusPillsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  radiusPill: {
    flex: 1,
    backgroundColor: Colors.slate100,
    paddingVertical: 7,
    borderRadius: 8,
    alignItems: 'center',
  },
  radiusPillActive: {
    backgroundColor: Colors.blue600,
  },
  radiusPillLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.slate600,
  },
  radiusPillLabelActive: {
    color: Colors.white,
  },
  tabFilterRow: {
    flexDirection: 'row',
    backgroundColor: Colors.slate100,
    borderRadius: 10,
    padding: 4,
    marginBottom: 10,
    gap: 6,
  },
  tabFilter: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 8,
  },
  tabFilterActive: {
    backgroundColor: Colors.white,
    shadowColor: Colors.slate900,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  tabFilterText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.slate600,
  },
  tabFilterTextActive: {
    color: Colors.slate900,
    fontWeight: '800',
  },
  feedInfoRow: {
    marginBottom: 6,
  },
  feedCountText: {
    fontSize: 11,
    color: Colors.slate400,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  listContent: {
    paddingBottom: 24,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    marginTop: 20,
    backgroundColor: Colors.white,
    marginHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.slate200,
    borderStyle: 'dashed',
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.slate800,
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 13,
    color: Colors.slate500,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  ticketCard: {
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 16,
    marginHorizontal: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: Colors.slate200,
    shadowColor: Colors.slate900,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
  },
  ticketCardEscalated: {
    borderColor: Colors.rose400,
    borderWidth: 1.5,
  },
  ticketCardRestored: {
    borderColor: Colors.amber400,
    borderWidth: 1.5,
  },
  officerEscalationBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: Colors.rose600,
    borderRadius: 10,
    padding: 10,
    marginBottom: 10,
  },
  officerEscalationTitle: {
    color: Colors.white,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  officerEscalationSub: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 10,
    marginTop: 2,
  },
  ticketPhotoWrap: {
    width: '100%',
    height: 180,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: Colors.slate100,
    marginBottom: 10,
    position: 'relative',
    borderWidth: 1,
    borderColor: Colors.slate200,
  },
  ticketImage: {
    width: '100%',
    height: '100%',
  },
  ticketPhotoBadge: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ticketPhotoBadgeText: {
    color: Colors.white,
    fontSize: 11,
    fontWeight: '700',
  },
  mapNavCard: {
    backgroundColor: Colors.slate50,
    borderWidth: 1,
    borderColor: Colors.slate200,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  mapNavHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  mapNavLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  mapNavTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.slate700,
    letterSpacing: 0.3,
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
  openMapBtn: {
    backgroundColor: Colors.blue600,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginTop: 8,
    shadowColor: Colors.blue600,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 2,
  },
  openMapBtnText: {
    color: Colors.white,
    fontSize: 12,
    fontWeight: '700',
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  distanceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.blue50,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  distanceText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.blue700,
  },
  jurisdictionBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: Colors.slate100,
  },
  jBBMP: {
    backgroundColor: Colors.blue100,
  },
  jKEB: {
    backgroundColor: Colors.rose100,
  },
  jurisdictionText: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.slate600,
  },
  jTextBBMP: {
    color: Colors.blue800,
  },
  jTextKEB: {
    color: Colors.rose700,
  },
  statusPill: {
    backgroundColor: Colors.amber50,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  stProgress: {
    backgroundColor: Colors.blue50,
  },
  stRestored: {
    backgroundColor: Colors.amber50,
    borderWidth: 1,
    borderColor: Colors.amber300,
  },
  stResolved: {
    backgroundColor: Colors.emerald50,
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.amber700,
  },
  stProgressText: {
    color: Colors.blue700,
  },
  stRestoredText: {
    color: Colors.amber800,
  },
  stResolvedText: {
    color: Colors.emerald700,
  },
  ticketTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.slate900,
    marginBottom: 4,
  },
  ticketDesc: {
    fontSize: 12,
    color: Colors.slate600,
    marginBottom: 8,
    lineHeight: 16,
  },
  ticketLocRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  ticketAddress: {
    fontSize: 12,
    color: Colors.slate500,
    flex: 1,
  },
  assignedRow: {
    flexDirection: 'row',
    marginBottom: 10,
  },
  assignedLabel: {
    fontSize: 11,
    color: Colors.slate400,
    fontWeight: '600',
  },
  assignedValue: {
    fontSize: 11,
    color: Colors.emerald700,
    fontWeight: '700',
  },
  claimSection: {
    borderTopWidth: 1,
    borderTopColor: Colors.slate100,
    paddingTop: 10,
    marginBottom: 10,
  },
  claimSectionTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.slate400,
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  claimButtonsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  claimBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
  },
  claimBtnBBMP: {
    backgroundColor: Colors.blue50,
    borderColor: Colors.blue200,
  },
  claimBtnKEB: {
    backgroundColor: Colors.rose50,
    borderColor: Colors.rose200,
  },
  claimBtnActive: {
    borderWidth: 2,
    borderColor: Colors.slate800,
  },
  claimBtnTextBBMP: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.blue700,
  },
  claimBtnTextKEB: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.rose600,
  },
  cardActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.slate100,
    paddingTop: 10,
  },
  resolveBtn: {
    backgroundColor: Colors.emerald600,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    flex: 1,
    justifyContent: 'center',
  },
  resolveBtnText: {
    color: Colors.white,
    fontSize: 12,
    fontWeight: '700',
  },
  awaitingCitizenBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.amber50,
    borderWidth: 1,
    borderColor: Colors.amber300,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    flex: 1,
  },
  awaitingCitizenText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.amber900,
  },
  closedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.emerald50,
    borderWidth: 1,
    borderColor: Colors.emerald300,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    flex: 1,
  },
  closedText: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.emerald800,
  },
  viewDetailsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  viewDetailsText: {
    fontSize: 12,
    color: Colors.slate600,
    fontWeight: '600',
  },
});

