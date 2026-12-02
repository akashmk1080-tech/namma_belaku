import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Linking,
  Alert,
} from 'react-native';
import {
  PhoneCall,
  Zap,
  Lightbulb,
  ShieldAlert,
  MapPin,
  Clock,
  ArrowRight,
  ExternalLink,
  Flame,
  CheckCircle2,
} from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { Colors } from '../theme/colors';
import { askCivicAssistant, CivicAssistantReply } from '../services/gemini';

export const ServicesScreen: React.FC = () => {
  const { isDark, colors } = useTheme();
  const [aiQuery, setAiQuery] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiReply, setAiReply] = useState<CivicAssistantReply | null>(null);

  const handleAskAi = async () => {
    if (!aiQuery.trim()) return;
    setAiLoading(true);
    try {
      const res = await askCivicAssistant(aiQuery);
      setAiReply(res);
    } finally {
      setAiLoading(false);
    }
  };
import { useResponsive } from '../utils/responsive';
import { showAlert } from '../utils/alert';

const WebSafeAlert = { alert: showAlert };

export const ServicesScreen: React.FC = () => {
  const { isDark, colors } = useTheme();
  const { isTablet, isDesktop } = useResponsive();

  const handleCall1912 = () => {
    WebSafeAlert.alert(
      'BESCOM 24x7 Emergency Line',
      'Call 1912 immediately for fallen live electrical wires, transformer sparks, or severe electrical safety hazards?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Call 1912',
          style: 'destructive',
          onPress: () => Linking.openURL('tel:1912'),
        },
      ]
    );
  };

  const handleCallBBMPHelpline = () => {
    WebSafeAlert.alert(
      'BBMP Control Room Helpline',
      'Call BBMP Central Control Room (080-22660000) for general civic infrastructure and streetlight grievances?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Call BBMP',
          onPress: () => Linking.openURL('tel:08022660000'),
        },
      ]
    );
  };

  const services = [
    {
      id: 'bescom-1912',
      title: 'BESCOM 24x7 Electrical Emergency',
      desc: 'Immediate dispatch for snapped high-voltage cables, exploding transformers, and electrical fire hazards.',
      sla: 'Response < 30 mins',
      icon: PhoneCall,
      iconColor: Colors.rose500,
      badge: 'URGENT 24x7',
      badgeColor: 'rgba(244, 63, 94, 0.18)',
      badgeTextColor: Colors.rose500,
      action: handleCall1912,
      actionText: 'Call 1912 Now',
    },
    {
      id: 'streetlight-repair',
      title: 'Streetlight Luminaire & LED Repair',
      desc: 'BBMP electrical gang inspection for burnt bulbs, flickering luminaires, and damaged brackets.',
      sla: 'Resolution: 24 - 48 Hours',
      icon: Lightbulb,
      iconColor: Colors.neonAmber,
      badge: 'BBMP ELECTRICAL',
      badgeColor: 'rgba(245, 158, 11, 0.16)',
      badgeTextColor: Colors.neonAmber,
    },
    {
      id: 'spark-wire',
      title: 'Overhead High-Tension Wire Hazard',
      desc: 'Lineman team dispatch for sparking conductors, low-hanging cables, and tree entanglement.',
      sla: 'Priority SLA: 4 Hours',
      icon: Zap,
      iconColor: Colors.neonCyan,
      badge: 'BESCOM GRID',
      badgeColor: 'rgba(6, 182, 212, 0.16)',
      badgeTextColor: Colors.neonCyan,
    },
    {
      id: 'transformer-safety',
      title: 'Transformer & Feeder Box Safety',
      desc: 'Protective enclosure fencing repair, oil leakage check, and earthing terminal restoration.',
      sla: 'SLA: 2 - 3 Days',
      icon: ShieldAlert,
      iconColor: Colors.emerald500,
      badge: 'SAFETY AUDIT',
      badgeColor: 'rgba(16, 185, 129, 0.16)',
      badgeTextColor: Colors.emerald500,
    },
    {
      id: 'dark-spots',
      title: 'Dark Spot Illumination & Pole Erection',
      desc: 'Propose new streetlight pole installations for unlit pedestrian footpaths and crime-prone stretches.',
      sla: 'SLA: 7 - 14 Days',
      icon: MapPin,
      iconColor: Colors.blue500,
      badge: 'CIVIC EXPANSION',
      badgeColor: 'rgba(59, 130, 246, 0.16)',
      badgeTextColor: Colors.blue500,
    },
  ];

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.contentContainer,
        { width: '100%', maxWidth: 1120, alignSelf: 'center' },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* Ask Belaku AI Quick Triage */}
      <View
        style={{
          backgroundColor: isDark ? 'rgba(15, 23, 42, 0.85)' : Colors.white,
          borderColor: isDark ? 'rgba(245, 158, 11, 0.35)' : Colors.slate200,
          borderWidth: 1,
          borderRadius: 18,
          padding: 16,
          marginBottom: 16,
        }}
      >
        <Text style={{ fontSize: 15, fontWeight: '800', color: colors.text, marginBottom: 4 }}>
          Ask Belaku AI (Quick Triage)
        </Text>
        <Text style={{ fontSize: 12, color: colors.textSecondary, marginBottom: 10 }}>
          Describe an electrical or streetlight issue to get instant authority, severity, and safety advice.
        </Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput
            value={aiQuery}
            onChangeText={setAiQuery}
            placeholder="e.g. sparking wire near bus stop"
            placeholderTextColor={Colors.slate400}
            style={{
              flex: 1,
              backgroundColor: isDark ? 'rgba(30, 41, 59, 0.9)' : Colors.slate50,
              color: colors.text,
              borderRadius: 10,
              paddingHorizontal: 12,
              paddingVertical: 10,
              borderWidth: 1,
              borderColor: isDark ? 'rgba(71, 85, 105, 0.6)' : Colors.slate200,
            }}
          />
          <TouchableOpacity
            onPress={handleAskAi}
            disabled={aiLoading}
            style={{
              backgroundColor: Colors.amber500,
              borderRadius: 10,
              paddingHorizontal: 16,
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            {aiLoading ? (
              <ActivityIndicator size="small" color="#FFF" />
            ) : (
              <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 13 }}>Ask AI</Text>
            )}
          </TouchableOpacity>
        </View>
        {aiReply && (
          <View
            style={{
              marginTop: 12,
              padding: 12,
              borderRadius: 10,
              backgroundColor: isDark ? 'rgba(245, 158, 11, 0.12)' : Colors.amber50,
            }}
          >
            <Text style={{ fontSize: 12, fontWeight: '800', color: Colors.amber500, marginBottom: 4 }}>
              Authority: {aiReply.authority} • Severity: {aiReply.severity}
            </Text>
            <Text style={{ fontSize: 13, color: colors.text, lineHeight: 18 }}>
              {aiReply.advice}
            </Text>
          </View>
        )}
      </View>

      {/* Header Banner */}
      <View style={styles.heroBanner}>
        <View style={styles.heroBadge}>
          <Flame size={13} color={Colors.neonAmber} />
          <Text style={styles.heroBadgeText}>NAMMA BENGALURU CIVIC GRID</Text>
        </View>
        <Text style={[styles.heroTitle, { color: colors.text }]}>
          Civic Services & Escalation Matrix
        </Text>
        <Text style={[styles.heroSubtitle, { color: colors.textSecondary }]}>
          Direct municipal and electrical grid assistance channels across 198 BBMP wards.
        </Text>
      </View>

      {/* Emergency Call Box */}
      <TouchableOpacity
        style={styles.emergencyCard}
        onPress={handleCall1912}
        activeOpacity={0.85}
      >
        <View style={styles.emergencyLeft}>
          <View style={styles.emergencyIconWrap}>
            <PhoneCall size={22} color="#FFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.emergencyHeadline}>BESCOM 24x7 Helpline: 1912</Text>
            <Text style={styles.emergencyDetail}>
              Tap to report live wires or sparks across Bengaluru
            </Text>
          </View>
        </View>
        <View style={styles.emergencyPill}>
          <Text style={styles.emergencyPillText}>CALL 1912</Text>
        </View>
      </TouchableOpacity>

      {/* Services List */}
      <Text style={[styles.sectionHeading, { color: colors.text }]}>
        Available Grid Services
      </Text>

      <View
        style={[
          (isTablet || isDesktop) && {
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 14,
          },
        ]}
      >
        {services.map((item) => {
          const Icon = item.icon;
          const cardWidthStyle = isDesktop
            ? { width: '32%' as const, marginBottom: 0 }
            : isTablet
            ? { width: '48.5%' as const, marginBottom: 0 }
            : {};
          return (
            <TouchableOpacity
              key={item.id}
              style={[
                styles.serviceCard,
                cardWidthStyle,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.cardBorder,
                },
              ]}
              onPress={item.action}
              activeOpacity={item.action ? 0.75 : 1}
            >
            <View style={styles.cardHeader}>
              <View
                style={[
                  styles.iconWrap,
                  { backgroundColor: `${item.iconColor}22` },
                ]}
              >
                <Icon size={18} color={item.iconColor} />
              </View>

              <View
                style={[
                  styles.badgeWrap,
                  { backgroundColor: item.badgeColor },
                ]}
              >
                <Text style={[styles.badgeText, { color: item.badgeTextColor }]}>
                  {item.badge}
                </Text>
              </View>
            </View>

            <Text style={[styles.serviceTitle, { color: colors.text }]}>
              {item.title}
            </Text>

            <Text style={[styles.serviceDesc, { color: colors.textSecondary }]}>
              {item.desc}
            </Text>

            <View style={styles.cardFooter}>
              <View style={styles.slaWrap}>
                <Clock size={12} color={colors.textMuted} />
                <Text style={[styles.slaText, { color: colors.textMuted }]}>
                  {item.sla}
                </Text>
              </View>

              {item.action && (
                <View style={styles.actionWrap}>
                  <Text style={[styles.actionText, { color: item.iconColor }]}>
                    {item.actionText}
                  </Text>
                  <ArrowRight size={13} color={item.iconColor} />
                </View>
              )}
            </View>
          </TouchableOpacity>
          );
        })}
      </View>

      {/* BBMP Control Room Secondary Helpline */}
      <TouchableOpacity
        style={[
          styles.bbmpCard,
          {
            backgroundColor: isDark ? 'rgba(59, 130, 246, 0.1)' : '#EFF6FF',
            borderColor: isDark ? 'rgba(59, 130, 246, 0.25)' : '#BFDBFE',
          },
        ]}
        onPress={handleCallBBMPHelpline}
        activeOpacity={0.8}
      >
        <View style={{ flex: 1 }}>
          <Text style={[styles.bbmpTitle, { color: colors.text }]}>
            BBMP Central Grievance Control Room
          </Text>
          <Text style={[styles.bbmpSub, { color: colors.textSecondary }]}>
            Toll-free line: 080-22660000 / 1533
          </Text>
        </View>
        <ExternalLink size={18} color={Colors.blue600} />
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 110,
  },
  heroBanner: {
    marginBottom: 18,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  heroBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.neonAmber,
    letterSpacing: 1,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.5,
    marginBottom: 4,
  },
  heroSubtitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  emergencyCard: {
    backgroundColor: Colors.rose600,
    borderRadius: 18,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
    shadowColor: Colors.rose600,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 6,
  },
  emergencyLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    marginRight: 10,
  },
  emergencyIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  emergencyHeadline: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 2,
  },
  emergencyDetail: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 11,
    fontWeight: '500',
  },
  emergencyPill: {
    backgroundColor: '#FFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  emergencyPillText: {
    color: Colors.rose700,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 12,
    letterSpacing: 0.2,
  },
  serviceCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  badgeWrap: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  badgeText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  serviceTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 6,
  },
  serviceDesc: {
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 12,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
    paddingTop: 10,
  },
  slaWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  slaText: {
    fontSize: 11,
    fontWeight: '600',
  },
  actionWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  actionText: {
    fontSize: 11,
    fontWeight: '800',
  },
  bbmpCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  bbmpTitle: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 2,
  },
  bbmpSub: {
    fontSize: 11,
  },
});

