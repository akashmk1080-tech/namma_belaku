import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Linking } from 'react-native';
import { showAlert } from '../utils/alert';

const Alert = { alert: showAlert };
import { Colors } from '../theme/colors';
import { useTheme } from '../theme/ThemeContext';
import { useLanguage } from '../i18n/LanguageContext';
import { Lightbulb, Clock, CheckCircle2, PhoneCall, AlertTriangle } from 'lucide-react-native';

interface MetricCardsProps {
  total: number;
  pending: number;
  resolved: number;
  inProgress: number;
  onFilterChange: (filter: 'all' | 'Pending' | 'In Progress' | 'Resolved') => void;
  activeFilter: 'all' | 'Pending' | 'In Progress' | 'Resolved';
}

export const MetricCards: React.FC<MetricCardsProps> = ({
  total,
  pending,
  resolved,
  inProgress,
  onFilterChange,
  activeFilter,
}) => {
  const { isDark, colors } = useTheme();
  const { t } = useLanguage();
  const handleCallEmergency = () => {
    Alert.alert(
      t('emergencyDialogTitle'),
      t('emergencyDialogBody'),
      [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('emergencyCallBtn'),
          style: 'destructive',
          onPress: () => Linking.openURL('tel:1912'),
        },
      ]
    );
  };

  return (
    <View style={styles.container}>
      {/* Emergency Helpline Banner */}
      <TouchableOpacity
        style={styles.emergencyBanner}
        onPress={handleCallEmergency}
        activeOpacity={0.85}
      >
        <View style={styles.emergencyLeft}>
          <View style={styles.emergencyIcon}>
            <PhoneCall size={18} color={Colors.white} />
          </View>
          <View style={styles.emergencyTextWrap}>
            <Text style={styles.emergencyTitle}>{t('emergencyHeadline')}</Text>
            <Text style={styles.emergencySub}>{t('emergencySub')}</Text>
          </View>
        </View>
        <View style={styles.callBadge}>
          <Text style={styles.callBadgeText}>{t('emergencyCallNow')}</Text>
        </View>
      </TouchableOpacity>

      {/* 3 Metric Cards matching Stitch Design */}
      <View style={styles.cardsRow}>
        {/* Total Issues Card */}
        <TouchableOpacity
          style={[
            styles.card,
            isDark ? { backgroundColor: '#111827', borderColor: 'rgba(59, 130, 246, 0.3)' } : styles.cardBlue,
            activeFilter === 'all' && styles.cardActive,
          ]}
          onPress={() => onFilterChange('all')}
          activeOpacity={0.75}
        >
          <View style={styles.cardHeader}>
            <Text style={[styles.cardLabel, isDark && { color: Colors.blue400 }]}>{t('metricTotal')}</Text>
            <View style={[styles.cardIconWrap, { backgroundColor: isDark ? 'rgba(59, 130, 246, 0.2)' : Colors.blue100 }]}>
              <Lightbulb size={16} color={isDark ? Colors.neonCyan : Colors.blue700} />
            </View>
          </View>
          <Text style={[styles.cardValue, { color: isDark ? Colors.white : Colors.blue800 }]}>{total}</Text>
          <Text style={[styles.cardFooter, isDark && { color: Colors.slate400 }]}>{t('metricTotalFooter')}</Text>
        </TouchableOpacity>

        {/* Pending Card (Amber) */}
        <TouchableOpacity
          style={[
            styles.card,
            isDark ? { backgroundColor: '#111827', borderColor: 'rgba(245, 158, 11, 0.3)' } : styles.cardAmber,
            activeFilter === 'Pending' && styles.cardActive,
          ]}
          onPress={() => onFilterChange('Pending')}
          activeOpacity={0.75}
        >
          <View style={styles.cardHeader}>
            <Text style={[styles.cardLabel, isDark && { color: Colors.neonAmber }]}>{t('metricPending')}</Text>
            <View style={[styles.cardIconWrap, { backgroundColor: isDark ? 'rgba(245, 158, 11, 0.2)' : Colors.amber100 }]}>
              <Clock size={16} color={isDark ? Colors.neonAmber : Colors.amber700} />
            </View>
          </View>
          <Text style={[styles.cardValue, { color: isDark ? Colors.neonAmber : Colors.amber700 }]}>{pending}</Text>
          <Text style={[styles.cardFooter, isDark && { color: Colors.slate400 }]}>{t('metricPendingFooter')}</Text>
        </TouchableOpacity>

        {/* Resolved Card (Emerald) */}
        <TouchableOpacity
          style={[
            styles.card,
            isDark ? { backgroundColor: '#111827', borderColor: 'rgba(16, 185, 129, 0.3)' } : styles.cardEmerald,
            activeFilter === 'Resolved' && styles.cardActive,
          ]}
          onPress={() => onFilterChange('Resolved')}
          activeOpacity={0.75}
        >
          <View style={styles.cardHeader}>
            <Text style={[styles.cardLabel, isDark && { color: Colors.neonEmerald }]}>{t('metricRestored')}</Text>
            <View style={[styles.cardIconWrap, { backgroundColor: isDark ? 'rgba(16, 185, 129, 0.2)' : Colors.emerald100 }]}>
              <CheckCircle2 size={16} color={isDark ? Colors.neonEmerald : Colors.emerald700} />
            </View>
          </View>
          <Text style={[styles.cardValue, { color: isDark ? Colors.neonEmerald : Colors.emerald700 }]}>{resolved}</Text>
          <Text style={[styles.cardFooter, isDark && { color: Colors.slate400 }]}>{t('metricRestoredFooter')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
  },
  emergencyBanner: {
    backgroundColor: Colors.rose600,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    shadowColor: Colors.rose600,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
    elevation: 3,
  },
  emergencyLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  emergencyIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emergencyTextWrap: {
    flex: 1,
  },
  emergencyTitle: {
    color: Colors.white,
    fontWeight: '800',
    fontSize: 13,
    letterSpacing: -0.2,
  },
  emergencySub: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 11,
  },
  callBadge: {
    backgroundColor: Colors.white,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  callBadgeText: {
    color: Colors.rose600,
    fontWeight: '800',
    fontSize: 11,
  },
  cardsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  card: {
    flex: 1,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1.5,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  cardBlue: {
    backgroundColor: Colors.blue50,
    borderColor: Colors.blue200,
    shadowColor: Colors.blue600,
  },
  cardAmber: {
    backgroundColor: Colors.amber50,
    borderColor: Colors.amber200,
    shadowColor: Colors.amber500,
  },
  cardEmerald: {
    backgroundColor: Colors.emerald50,
    borderColor: Colors.emerald200,
    shadowColor: Colors.emerald600,
  },
  cardActive: {
    borderColor: Colors.slate900,
    transform: [{ scale: 1.02 }],
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.slate600,
    letterSpacing: 0.5,
  },
  cardIconWrap: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardValue: {
    fontSize: 24,
    fontWeight: '800',
    marginTop: 6,
  },
  cardFooter: {
    fontSize: 11,
    color: Colors.slate500,
    fontWeight: '500',
    marginTop: 2,
  },
});
