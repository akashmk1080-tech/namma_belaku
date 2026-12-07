import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Home, ListOrdered, Wrench, User } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { useLanguage } from '../i18n/LanguageContext';
import { Colors } from '../theme/colors';

export type MainTabType = 'HOME' | 'TRACK' | 'SERVICES' | 'ACCOUNT';

interface FloatingTabBarProps {
  activeTab: MainTabType;
  onTabChange: (tab: MainTabType) => void;
  trackBadgeCount?: number;
}

export const FloatingTabBar: React.FC<FloatingTabBarProps> = ({
  activeTab,
  onTabChange,
  trackBadgeCount = 0,
}) => {
  const { isDark } = useTheme();
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();

  const tabs: { key: MainTabType; label: string; icon: any }[] = [
    { key: 'HOME', label: t('tabHome'), icon: Home },
    { key: 'TRACK', label: t('tabTrack'), icon: ListOrdered },
    { key: 'SERVICES', label: t('tabServices'), icon: Wrench },
    { key: 'ACCOUNT', label: t('tabAccount'), icon: User },
  ];

  // Safely padding bottom for devices with physical nav buttons or gesture bars
  const bottomPadding = Math.max(insets.bottom, 10);

  return (
    <View style={[styles.tabBarWrapper, { paddingBottom: bottomPadding }]}>
      <View
        style={[
          styles.glassContainer,
          {
            width: '100%',
            maxWidth: 540,
            alignSelf: 'center',
            backgroundColor: isDark
              ? 'rgba(15, 23, 42, 0.94)'
              : 'rgba(255, 255, 255, 0.96)',
            borderColor: isDark
              ? 'rgba(255, 255, 255, 0.12)'
              : 'rgba(226, 232, 240, 0.95)',
          },
        ]}
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.key;
          const Icon = tab.icon;

          return (
            <TouchableOpacity
              key={tab.key}
              style={[
                styles.tabItem,
                isActive && {
                  backgroundColor: isDark
                    ? 'rgba(245, 158, 11, 0.16)'
                    : 'rgba(245, 158, 11, 0.12)',
                },
              ]}
              onPress={() => onTabChange(tab.key)}
              activeOpacity={0.7}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={tab.label}
            >
              <View style={styles.iconWrap}>
                <Icon
                  size={20}
                  color={
                    isActive
                      ? Colors.neonAmber
                      : isDark
                      ? Colors.slate400
                      : Colors.slate500
                  }
                  strokeWidth={isActive ? 2.4 : 1.8}
                />
                {tab.key === 'TRACK' && trackBadgeCount > 0 && (
                  <View style={styles.badgeWrap}>
                    <Text style={styles.badgeText}>
                      {trackBadgeCount > 9 ? '9+' : trackBadgeCount}
                    </Text>
                  </View>
                )}
              </View>

              <Text
                style={[
                  styles.tabLabel,
                  {
                    color: isActive
                      ? isDark
                        ? Colors.neonAmber
                        : Colors.amber700
                      : isDark
                      ? Colors.slate400
                      : Colors.slate500,
                    fontWeight: isActive ? '800' : '500',
                  },
                ]}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  tabBarWrapper: {
    paddingHorizontal: 16,
    paddingTop: 6,
    backgroundColor: 'transparent',
  },
  glassContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    height: 62,
    borderRadius: 24,
    borderWidth: 1.2,
    paddingHorizontal: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 14,
    elevation: 8,
  },
  tabItem: {
    flex: 1,
    height: 48,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 4,
  },
  iconWrap: {
    position: 'relative',
    marginBottom: 2,
  },
  badgeWrap: {
    position: 'absolute',
    top: -4,
    right: -8,
    backgroundColor: Colors.rose600,
    borderRadius: 8,
    minWidth: 15,
    height: 15,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    color: '#FFF',
    fontSize: 9,
    fontWeight: '900',
  },
  tabLabel: {
    fontSize: 11,
    letterSpacing: 0.2,
  },
});
