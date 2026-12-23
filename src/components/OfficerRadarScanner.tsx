import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Easing,
  TouchableOpacity,
  Platform,
} from 'react-native';
import Svg, {
  Circle,
  Line,
  Defs,
  LinearGradient,
  RadialGradient,
  Stop,
  G,
  Text as SvgText,
} from 'react-native-svg';
import { Colors } from '../theme/colors';
import { Issue, UserRole, computeHaversineDistance } from '../services/issuesService';
import {
  Compass,
  Crosshair,
  ShieldAlert,
  Flame,
  Zap,
  Radio,
  ChevronDown,
  ChevronUp,
  MapPin,
  AlertTriangle,
  LocateFixed,
} from 'lucide-react-native';

const RADAR_SIZE = 260;
const RADAR_CENTER = RADAR_SIZE / 2;
const RADAR_RADIUS = 105;

interface OfficerRadarScannerProps {
  officerLat: number;
  officerLon: number;
  isGpsLive: boolean;
  maxRadiusKm: number;
  onRadiusChange: (km: number) => void;
  radiusOptions: number[];
  issues: Issue[];
  userRole: UserRole;
  onSelectIssue?: (issue: Issue) => void;
  isDark: boolean;
}

export const OfficerRadarScanner: React.FC<OfficerRadarScannerProps> = ({
  officerLat,
  officerLon,
  isGpsLive,
  maxRadiusKm,
  onRadiusChange,
  radiusOptions,
  issues,
  userRole,
  onSelectIssue,
  isDark,
}) => {
  const isBBMP = userRole !== 'KEB';

  // Primary tactical colors
  const primaryColor = isBBMP ? '#2563EB' : '#E11D48'; // Blue for BBMP, Crimson for KEB
  const accentColor = isBBMP ? '#F59E0B' : '#06B6D4';  // Amber for BBMP, Cyan for KEB
  const gridColor = isDark
    ? isBBMP ? 'rgba(59, 130, 246, 0.28)' : 'rgba(225, 29, 72, 0.28)'
    : isBBMP ? 'rgba(37, 99, 235, 0.22)' : 'rgba(225, 29, 72, 0.22)';

  const [isExpanded, setIsExpanded] = useState(true);
  const [selectedBlipId, setSelectedBlipId] = useState<string | null>(null);

  // Radar continuous 360° sweep rotation
  const sweepAnim = useRef(new Animated.Value(0)).current;
  // Sonar pulsing ring expansion
  const sonarAnim = useRef(new Animated.Value(0)).current;
  // Hazard blip pulse
  const blipPulse = useRef(new Animated.Value(0.85)).current;

  useEffect(() => {
    // 360-degree radar beam sweep (3 seconds per full rotation)
    const sweepLoop = Animated.loop(
      Animated.timing(sweepAnim, {
        toValue: 1,
        duration: 3200,
        easing: Easing.linear,
        useNativeDriver: Platform.OS !== 'web',
      })
    );
    sweepLoop.start();

    // Outward sonar echo wave
    const sonarLoop = Animated.loop(
      Animated.timing(sonarAnim, {
        toValue: 1,
        duration: 2400,
        easing: Easing.out(Easing.ease),
        useNativeDriver: Platform.OS !== 'web',
      })
    );
    sonarLoop.start();

    // Subtle blip pulsing
    const blipLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(blipPulse, {
          toValue: 1.25,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(blipPulse, {
          toValue: 0.85,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== 'web',
        }),
      ])
    );
    blipLoop.start();

    return () => {
      sweepLoop.stop();
      sonarLoop.stop();
      blipLoop.stop();
    };
  }, [sweepAnim, sonarAnim, blipPulse]);

  const sweepRotation = sweepAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const sonarScale = sonarAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.15, 1.0],
  });

  const sonarOpacity = sonarAnim.interpolate({
    inputRange: [0, 0.4, 1],
    outputRange: [0.75, 0.35, 0],
  });

  // Calculate radar screen positions for all detected issues within maxRadiusKm (0 = All)
  const blips = useMemo(() => {
    const distances = issues.map((issue) =>
      computeHaversineDistance(officerLat, officerLon, issue.latitude, issue.longitude)
    );
    const effectiveMaxKm =
      maxRadiusKm > 0 ? maxRadiusKm : Math.max(50, ...distances, 1);

    return issues
      .map((issue, idx) => {
        const distKm = distances[idx];

        if (maxRadiusKm > 0 && distKm > maxRadiusKm * 1.05) return null; // Outside scan radius

        // Bearing calculation: 0 = North, pi/2 = East, pi = South, 3pi/2 = West
        const dLon = ((issue.longitude - officerLon) * Math.PI) / 180;
        const lat1 = (officerLat * Math.PI) / 180;
        const lat2 = (issue.latitude * Math.PI) / 180;

        const y = Math.sin(dLon) * Math.cos(lat2);
        const x =
          Math.cos(lat1) * Math.sin(lat2) -
          Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);

        const bearing = Math.atan2(y, x);

        // Normalize distance: 0 at center, RADAR_RADIUS at effectiveMaxKm
        const normDist = (Math.min(distKm, effectiveMaxKm) / effectiveMaxKm) * RADAR_RADIUS;

        // Position on radar screen
        const blipX = RADAR_CENTER + normDist * Math.sin(bearing);
        const blipY = RADAR_CENTER - normDist * Math.cos(bearing);

        return {
          ...issue,
          distKm,
          blipX,
          blipY,
        };
      })
      .filter(Boolean) as (Issue & { distKm: number; blipX: number; blipY: number })[];
  }, [issues, officerLat, officerLon, maxRadiusKm]);

  const criticalCount = blips.filter((b) => b.severity === 'Critical' || b.severity === 'High').length;
  const activeBlip = blips.find((b) => b.id === selectedBlipId);

  return (
    <View
      style={[
        styles.radarCard,
        {
          backgroundColor: isDark ? 'rgba(10, 18, 38, 0.95)' : 'rgba(255, 255, 255, 0.96)',
          borderColor: isDark ? gridColor : 'rgba(203, 213, 225, 0.85)',
          shadowColor: primaryColor,
        },
      ]}
    >
      {/* HUD Header Bar */}
      <View style={styles.hudHeader}>
        <View style={styles.hudTitleRow}>
          <View style={[styles.radarIndicatorCircle, { backgroundColor: isBBMP ? '#2563EB' : '#E11D48' }]}>
            <Radio size={14} color="#FFFFFF" />
          </View>
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={[styles.hudTitleText, { color: isDark ? '#F8FAFC' : '#0F172A' }]}>
                {isBBMP ? 'BBMP Civic Grid Radar' : 'KEB High-Voltage Radar'}
              </Text>
              <View
                style={[
                  styles.livePill,
                  { backgroundColor: isGpsLive ? 'rgba(16, 185, 129, 0.18)' : 'rgba(245, 158, 11, 0.18)' },
                ]}
              >
                <View
                  style={[
                    styles.liveDot,
                    { backgroundColor: isGpsLive ? '#10B981' : '#F59E0B' },
                  ]}
                />
                <Text
                  style={[
                    styles.liveText,
                    { color: isGpsLive ? '#10B981' : '#F59E0B' },
                  ]}
                >
                  {isGpsLive ? 'LIVE' : 'DEFAULT GPS'}
                </Text>
              </View>
            </View>
            <Text style={[styles.hudSubtitle, { color: isDark ? '#94A3B8' : '#64748B' }]}>
              {blips.length} hazards scanned {maxRadiusKm > 0 ? `within ${maxRadiusKm} km range` : 'across all areas'}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.expandToggleBtn}
          onPress={() => setIsExpanded(!isExpanded)}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          {isExpanded ? (
            <ChevronUp size={20} color={isDark ? '#94A3B8' : '#64748B'} />
          ) : (
            <ChevronDown size={20} color={isDark ? '#94A3B8' : '#64748B'} />
          )}
        </TouchableOpacity>
      </View>

      {/* Expanded Interactive Radar View */}
      {isExpanded && (
        <View style={styles.radarBody}>
          {/* Radar Screen Visual */}
          <View style={styles.screenWrapper}>
            {/* SVG Background Grid & Concentric Sonar Rings */}
            <Svg width={RADAR_SIZE} height={RADAR_SIZE} style={StyleSheet.absoluteFill}>
              <Defs>
                {/* Radial Glow in center */}
                <RadialGradient id="radarCenterGlow" cx="50%" cy="50%" r="50%">
                  <Stop offset="0%" stopColor={primaryColor} stopOpacity={0.25} />
                  <Stop offset="65%" stopColor={primaryColor} stopOpacity={0.06} />
                  <Stop offset="100%" stopColor={primaryColor} stopOpacity={0.0} />
                </RadialGradient>

                {/* Sweep sector gradient */}
                <LinearGradient id="sweepGradient" x1="0" y1="0" x2="1" y2="1">
                  <Stop offset="0%" stopColor={accentColor} stopOpacity={0.38} />
                  <Stop offset="40%" stopColor={primaryColor} stopOpacity={0.16} />
                  <Stop offset="100%" stopColor={primaryColor} stopOpacity={0.0} />
                </LinearGradient>
              </Defs>

              {/* Ambient radial center background */}
              <Circle
                cx={RADAR_CENTER}
                cy={RADAR_CENTER}
                r={RADAR_RADIUS}
                fill="url(#radarCenterGlow)"
              />

              {/* Concentric Range Rings */}
              {/* Outer Boundary Ring */}
              <Circle
                cx={RADAR_CENTER}
                cy={RADAR_CENTER}
                r={RADAR_RADIUS}
                stroke={gridColor}
                strokeWidth={1.5}
                fill="none"
              />
              {/* 2/3 Radius Ring */}
              <Circle
                cx={RADAR_CENTER}
                cy={RADAR_CENTER}
                r={(RADAR_RADIUS * 2) / 3}
                stroke={gridColor}
                strokeWidth={1}
                strokeDasharray="4, 4"
                fill="none"
              />
              {/* 1/3 Radius Ring */}
              <Circle
                cx={RADAR_CENTER}
                cy={RADAR_CENTER}
                r={RADAR_RADIUS / 3}
                stroke={gridColor}
                strokeWidth={1}
                fill="none"
              />

              {/* Crosshair Axes */}
              {/* North-South Line */}
              <Line
                x1={RADAR_CENTER}
                y1={RADAR_CENTER - RADAR_RADIUS}
                x2={RADAR_CENTER}
                y2={RADAR_CENTER + RADAR_RADIUS}
                stroke={gridColor}
                strokeWidth={1}
                strokeDasharray="3, 3"
              />
              {/* East-West Line */}
              <Line
                x1={RADAR_CENTER - RADAR_RADIUS}
                y1={RADAR_CENTER}
                x2={RADAR_CENTER + RADAR_RADIUS}
                y2={RADAR_CENTER}
                stroke={gridColor}
                strokeWidth={1}
                strokeDasharray="3, 3"
              />

              {/* Diagonal 45° Guidelines */}
              <Line
                x1={RADAR_CENTER - RADAR_RADIUS * 0.7}
                y1={RADAR_CENTER - RADAR_RADIUS * 0.7}
                x2={RADAR_CENTER + RADAR_RADIUS * 0.7}
                y2={RADAR_CENTER + RADAR_RADIUS * 0.7}
                stroke={gridColor}
                strokeWidth={0.5}
                strokeDasharray="2, 4"
              />
              <Line
                x1={RADAR_CENTER - RADAR_RADIUS * 0.7}
                y1={RADAR_CENTER + RADAR_RADIUS * 0.7}
                x2={RADAR_CENTER + RADAR_RADIUS * 0.7}
                y2={RADAR_CENTER - RADAR_RADIUS * 0.7}
                stroke={gridColor}
                strokeWidth={0.5}
                strokeDasharray="2, 4"
              />

              {/* Compass Cardinal Points */}
              <SvgText
                x={RADAR_CENTER}
                y={RADAR_CENTER - RADAR_RADIUS + 14}
                fill={accentColor}
                fontSize={10}
                fontWeight="800"
                textAnchor="middle"
              >
                N
              </SvgText>
              <SvgText
                x={RADAR_CENTER + RADAR_RADIUS - 12}
                y={RADAR_CENTER + 4}
                fill={isDark ? '#94A3B8' : '#64748B'}
                fontSize={9}
                fontWeight="700"
                textAnchor="middle"
              >
                E
              </SvgText>
              <SvgText
                x={RADAR_CENTER}
                y={RADAR_CENTER + RADAR_RADIUS - 6}
                fill={isDark ? '#94A3B8' : '#64748B'}
                fontSize={9}
                fontWeight="700"
                textAnchor="middle"
              >
                S
              </SvgText>
              <SvgText
                x={RADAR_CENTER - RADAR_RADIUS + 12}
                y={RADAR_CENTER + 4}
                fill={isDark ? '#94A3B8' : '#64748B'}
                fontSize={9}
                fontWeight="700"
                textAnchor="middle"
              >
                W
              </SvgText>

              {/* Distance Range Labels on Rings */}
              <SvgText
                x={RADAR_CENTER + 6}
                y={RADAR_CENTER - (RADAR_RADIUS * 2) / 3 + 12}
                fill={isDark ? 'rgba(148, 163, 184, 0.7)' : 'rgba(100, 116, 139, 0.7)'}
                fontSize={8}
                fontWeight="600"
              >
                {maxRadiusKm > 0 ? `${Math.round((maxRadiusKm * 2) / 3)}km` : 'City'}
              </SvgText>
              <SvgText
                x={RADAR_CENTER + 6}
                y={RADAR_CENTER - RADAR_RADIUS / 3 + 12}
                fill={isDark ? 'rgba(148, 163, 184, 0.7)' : 'rgba(100, 116, 139, 0.7)'}
                fontSize={8}
                fontWeight="600"
              >
                {maxRadiusKm > 0 ? `${Math.round(maxRadiusKm / 3)}km` : 'Ward'}
              </SvgText>
            </Svg>

            {/* Pulsing Sonar Echo Ring */}
            <Animated.View
              style={[
                styles.sonarRing,
                {
                  borderColor: accentColor,
                  transform: [{ scale: sonarScale }],
                  opacity: sonarOpacity,
                },
              ]}
              pointerEvents="none"
            />

            {/* Rotating 360° Radar Sweeper Beam */}
            <Animated.View
              style={[
                styles.sweeperContainer,
                { transform: [{ rotate: sweepRotation }] },
              ]}
              pointerEvents="none"
            >
              <Svg width={RADAR_SIZE} height={RADAR_SIZE}>
                <Defs>
                  <LinearGradient id="sweepFan" x1="0" y1="0" x2="1" y2="0.6">
                    <Stop offset="0%" stopColor={accentColor} stopOpacity={0.42} />
                    <Stop offset="30%" stopColor={primaryColor} stopOpacity={0.2} />
                    <Stop offset="100%" stopColor={primaryColor} stopOpacity={0.0} />
                  </LinearGradient>
                </Defs>
                {/* 45-degree sweeping wedge */}
                <Line
                  x1={RADAR_CENTER}
                  y1={RADAR_CENTER}
                  x2={RADAR_CENTER}
                  y2={RADAR_CENTER - RADAR_RADIUS}
                  stroke={accentColor}
                  strokeWidth={2}
                />
              </Svg>
            </Animated.View>

            {/* Officer Center GPS Target Anchor */}
            <View style={styles.centerOfficerTarget} pointerEvents="none">
              <View style={[styles.officerPulseCore, { backgroundColor: primaryColor }]} />
              <Crosshair size={14} color="#FFFFFF" />
            </View>

            {/* Plotted Hazard Blips */}
            {blips.map((blip) => {
              const isSelected = blip.id === selectedBlipId;
              const isCritical = blip.severity === 'Critical' || blip.severity === 'High';
              const isResolved = blip.status === 'Resolved' || blip.status === 'Restored';

              let blipColor = '#F59E0B'; // Amber default
              if (isCritical) blipColor = '#EF4444'; // Red
              if (isResolved) blipColor = '#10B981'; // Green
              if (blip.category === 'Sparking Wire' || blip.category === 'Transformer Hazard') {
                blipColor = '#F43F5E'; // Electric rose
              }

              return (
                <TouchableOpacity
                  key={blip.id}
                  style={[
                    styles.blipTouchTarget,
                    {
                      left: blip.blipX - 14,
                      top: blip.blipY - 14,
                    },
                  ]}
                  onPress={() => {
                    setSelectedBlipId(blip.id);
                    if (onSelectIssue) onSelectIssue(blip);
                  }}
                  activeOpacity={0.7}
                >
                  {/* Outer pulse for critical or selected blips */}
                  {(isCritical || isSelected) && (
                    <Animated.View
                      style={[
                        styles.blipPulseRing,
                        {
                          borderColor: blipColor,
                          transform: [{ scale: blipPulse }],
                        },
                      ]}
                    />
                  )}

                  {/* Main Blip Dot */}
                  <View
                    style={[
                      styles.blipDot,
                      {
                        backgroundColor: blipColor,
                        borderColor: isSelected ? '#FFFFFF' : 'rgba(0,0,0,0.4)',
                        transform: [{ scale: isSelected ? 1.3 : 1.0 }],
                      },
                    ]}
                  />
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Active Blip Mini-Card HUD Inspector */}
          {activeBlip ? (
            <TouchableOpacity
              style={[
                styles.blipInspectorCard,
                {
                  backgroundColor: isDark ? 'rgba(30, 41, 59, 0.9)' : 'rgba(241, 245, 249, 0.95)',
                  borderColor: activeBlip.severity === 'Critical' ? '#EF4444' : primaryColor,
                },
              ]}
              onPress={() => onSelectIssue && onSelectIssue(activeBlip)}
            >
              <View style={styles.inspectorLeft}>
                <View
                  style={[
                    styles.inspectorIconWrap,
                    {
                      backgroundColor:
                        activeBlip.severity === 'Critical'
                          ? 'rgba(239, 68, 68, 0.18)'
                          : 'rgba(37, 99, 235, 0.18)',
                    },
                  ]}
                >
                  {activeBlip.category.includes('Wire') || activeBlip.category.includes('Transformer') ? (
                    <Zap size={16} color={activeBlip.severity === 'Critical' ? '#EF4444' : primaryColor} />
                  ) : (
                    <Flame size={16} color={activeBlip.severity === 'Critical' ? '#EF4444' : accentColor} />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.inspectorTitle, { color: isDark ? '#FFFFFF' : '#0F172A' }]} numberOfLines={1}>
                    {activeBlip.title}
                  </Text>
                  <Text style={[styles.inspectorSub, { color: isDark ? '#94A3B8' : '#64748B' }]} numberOfLines={1}>
                    {activeBlip.distKm.toFixed(1)} km away • {activeBlip.address.split(',')[0]}
                  </Text>
                </View>
              </View>

              <View style={styles.inspectorRight}>
                <View
                  style={[
                    styles.severityBadge,
                    {
                      backgroundColor:
                        activeBlip.severity === 'Critical'
                          ? 'rgba(239, 68, 68, 0.2)'
                          : 'rgba(245, 158, 11, 0.2)',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.severityBadgeText,
                      { color: activeBlip.severity === 'Critical' ? '#EF4444' : '#F59E0B' },
                    ]}
                  >
                    {activeBlip.severity.toUpperCase()}
                  </Text>
                </View>
                <Text style={styles.inspectorTapText}>Tap to Inspect &rarr;</Text>
              </View>
            </TouchableOpacity>
          ) : (
            <View style={styles.radarLegendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: '#EF4444' }]} />
                <Text style={[styles.legendText, { color: isDark ? '#94A3B8' : '#64748B' }]}>
                  Critical ({criticalCount})
                </Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: '#F59E0B' }]} />
                <Text style={[styles.legendText, { color: isDark ? '#94A3B8' : '#64748B' }]}>
                  Medium ({blips.length - criticalCount})
                </Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: primaryColor }]} />
                <Text style={[styles.legendText, { color: isDark ? '#94A3B8' : '#64748B' }]}>
                  Center = Your GPS
                </Text>
              </View>
            </View>
          )}

          {/* Quick Patrol Range Selector Pills */}
          <View style={styles.rangeSelectorContainer}>
            <Text style={[styles.rangeLabel, { color: isDark ? '#94A3B8' : '#64748B' }]}>
              RADAR RANGE SECTOR:
            </Text>
            <View style={styles.pillsRow}>
              {radiusOptions.map((km) => {
                const active = maxRadiusKm === km;
                return (
                  <TouchableOpacity
                    key={km}
                    style={[
                      styles.rangePill,
                      {
                        backgroundColor: active
                          ? primaryColor
                          : isDark
                          ? 'rgba(30, 41, 59, 0.7)'
                          : 'rgba(241, 245, 249, 0.9)',
                        borderColor: active ? primaryColor : 'transparent',
                      },
                    ]}
                    onPress={() => onRadiusChange(km)}
                  >
                    <Text
                      style={[
                        styles.rangePillText,
                        { color: active ? '#FFFFFF' : isDark ? '#CBD5E1' : '#475569' },
                      ]}
                    >
                      {km === 0 ? 'All' : `${km} km`}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  radarCard: {
    marginHorizontal: 16,
    marginTop: 10,
    marginBottom: 12,
    borderRadius: 20,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 14,
    elevation: 6,
  },
  hudHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  hudTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  radarIndicatorCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  hudTitleText: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  liveText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  hudSubtitle: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 1,
  },
  expandToggleBtn: {
    padding: 6,
  },
  radarBody: {
    alignItems: 'center',
    paddingBottom: 14,
  },
  screenWrapper: {
    width: RADAR_SIZE,
    height: RADAR_SIZE,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
    marginVertical: 4,
  },
  sonarRing: {
    position: 'absolute',
    width: RADAR_RADIUS * 2,
    height: RADAR_RADIUS * 2,
    borderRadius: RADAR_RADIUS,
    borderWidth: 1.5,
  },
  sweeperContainer: {
    position: 'absolute',
    width: RADAR_SIZE,
    height: RADAR_SIZE,
    justifyContent: 'center',
    alignItems: 'center',
  },
  centerOfficerTarget: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  officerPulseCore: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderRadius: 9,
    opacity: 0.85,
  },
  blipTouchTarget: {
    position: 'absolute',
    width: 28,
    height: 28,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  blipDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
  },
  blipPulseRing: {
    position: 'absolute',
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    opacity: 0.65,
  },
  blipInspectorCard: {
    width: '90%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 8,
  },
  inspectorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  inspectorIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
  },
  inspectorTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  inspectorSub: {
    fontSize: 10,
    marginTop: 1,
  },
  inspectorRight: {
    alignItems: 'flex-end',
    marginLeft: 8,
  },
  severityBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginBottom: 2,
  },
  severityBadgeText: {
    fontSize: 8,
    fontWeight: '800',
  },
  inspectorTapText: {
    fontSize: 9,
    fontWeight: '600',
    color: Colors.amber500,
  },
  radarLegendRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    marginTop: 6,
    marginBottom: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 10,
    fontWeight: '600',
  },
  rangeSelectorContainer: {
    width: '92%',
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 163, 184, 0.15)',
  },
  rangeLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  pillsRow: {
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'space-between',
  },
  rangePill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  rangePillText: {
    fontSize: 11,
    fontWeight: '700',
  },
});

