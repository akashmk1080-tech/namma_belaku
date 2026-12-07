import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Image,
} from 'react-native';
import {
  User,
  Mail,
  Phone,
  MapPin,
  Building2,
  ShieldCheck,
  LogOut,
  Moon,
  Sun,
  Flame,
  CheckCircle2,
  Languages,
} from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { useLanguage } from '../i18n/LanguageContext';
import { Colors } from '../theme/colors';
import { UserRole } from '../services/issuesService';
import { CURRENT_APP_VERSION } from '../services/updateService';
import { showAlert } from '../utils/alert';

interface AccountScreenProps {
  user: {
    id: string;
    fullName: string;
    primaryEmailAddress?: { emailAddress: string } | null;
    role: UserRole;
    ward: string;
    department?: string;
    imageUrl?: string;
    phone?: string | null;
  };
  onSignOut: () => void;
}

export const AccountScreen: React.FC<AccountScreenProps> = ({ user, onSignOut }) => {
  const { isDark, toggleTheme, colors } = useTheme();
  const { isKannada, setLanguage, t } = useLanguage();

  const handleConfirmSignOut = () => {
    showAlert(
      t('accountSignOutTitle'),
      t('accountSignOutConfirm'),
      [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('accountSignOutAction'),
          style: 'destructive',
          onPress: onSignOut,
        },
      ]
    );
  };

  const getRoleLabel = () => {
    switch (user.role) {
      case 'BBMP':
        return t('bbmpOfficer');
      case 'KEB':
        return t('kebOfficer');
      default:
        return t('citizenResident');
    }
  };

  const getRoleBadgeStyle = () => {
    switch (user.role) {
      case 'BBMP':
        return {
          bg: 'rgba(59, 130, 246, 0.16)',
          text: Colors.blue500,
          border: 'rgba(59, 130, 246, 0.3)',
        };
      case 'KEB':
        return {
          bg: 'rgba(245, 158, 11, 0.16)',
          text: Colors.neonAmber,
          border: 'rgba(245, 158, 11, 0.3)',
        };
      default:
        return {
          bg: 'rgba(16, 185, 129, 0.16)',
          text: Colors.emerald500,
          border: 'rgba(16, 185, 129, 0.3)',
        };
    }
  };

  const roleBadge = getRoleBadgeStyle();
  const initials = (user.fullName || 'Citizen')
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.contentContainer,
        { width: '100%', maxWidth: 720, alignSelf: 'center' },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {/* Profile Header Card */}
      <View
        style={[
          styles.profileHeaderCard,
          {
            backgroundColor: colors.card,
            borderColor: colors.cardBorder,
          },
        ]}
      >
        <View style={styles.avatarWrap}>
          {user.imageUrl ? (
            <Image source={{ uri: user.imageUrl }} style={styles.avatarImg} />
          ) : (
            <View style={styles.initialsAvatar}>
              <Text style={styles.initialsText}>{initials}</Text>
            </View>
          )}
          <View style={styles.activeDot} />
        </View>

        <Text style={[styles.profileName, { color: colors.text }]}>
          {user.fullName || 'Citizen User'}
        </Text>

        <View
          style={[
            styles.roleBadge,
            {
              backgroundColor: roleBadge.bg,
              borderColor: roleBadge.border,
            },
          ]}
        >
          <ShieldCheck size={12} color={roleBadge.text} />
          <Text style={[styles.roleBadgeText, { color: roleBadge.text }]}>
            {getRoleLabel()}
          </Text>
        </View>
      </View>

      {/* Account Details Section */}
      <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
        {t('accountProfileCredentials')}
      </Text>

      <View
        style={[
          styles.infoGroup,
          {
            backgroundColor: colors.card,
            borderColor: colors.cardBorder,
          },
        ]}
      >
        {/* Email */}
        <View style={styles.infoRow}>
          <View style={styles.infoIconWrap}>
            <Mail size={16} color={colors.primary} />
          </View>
          <View style={styles.infoTextWrap}>
            <Text style={[styles.infoLabel, { color: colors.textMuted }]}>
              {t('accountRegisteredEmail')}
            </Text>
            <Text style={[styles.infoValue, { color: colors.text }]}>
              {user.primaryEmailAddress?.emailAddress || 'citizen@nammabelaku.org'}
            </Text>
          </View>
        </View>

        <View style={[styles.rowDivider, { backgroundColor: colors.divider }]} />

        {/* Ward / Location */}
        <View style={styles.infoRow}>
          <View style={styles.infoIconWrap}>
            <MapPin size={16} color={Colors.neonCyan} />
          </View>
          <View style={styles.infoTextWrap}>
            <Text style={[styles.infoLabel, { color: colors.textMuted }]}>
              {t('accountWardJurisdiction')}
            </Text>
            <Text style={[styles.infoValue, { color: colors.text }]}>
              {user.ward || 'Indiranagar Ward 112, Bengaluru'}
            </Text>
          </View>
        </View>

        <View style={[styles.rowDivider, { backgroundColor: colors.divider }]} />

        {/* Department / Division */}
        <View style={styles.infoRow}>
          <View style={styles.infoIconWrap}>
            <Building2 size={16} color={Colors.emerald500} />
          </View>
          <View style={styles.infoTextWrap}>
            <Text style={[styles.infoLabel, { color: colors.textMuted }]}>
              {t('accountDepartmentRole')}
            </Text>
            <Text style={[styles.infoValue, { color: colors.text }]}>
              {user.department || (user.role === 'PUBLIC' ? t('publicCitizenReporter') : `${user.role} ${t('gridDivisionSuffix')}`)}
            </Text>
          </View>
        </View>

        <View style={[styles.rowDivider, { backgroundColor: colors.divider }]} />

        {/* User ID */}
        <View style={styles.infoRow}>
          <View style={styles.infoIconWrap}>
            <ShieldCheck size={16} color={colors.textSecondary} />
          </View>
          <View style={styles.infoTextWrap}>
            <Text style={[styles.infoLabel, { color: colors.textMuted }]}>
              {t('accountUid')}
            </Text>
            <Text style={[styles.infoValue, { color: colors.textSecondary, fontSize: 11 }]}>
              {user.id}
            </Text>
          </View>
        </View>
      </View>

      {/* App Preferences */}
      <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
        {t('accountAppPreferences')}
      </Text>

      <View
        style={[
          styles.infoGroup,
          {
            backgroundColor: colors.card,
            borderColor: colors.cardBorder,
          },
        ]}
      >
        <TouchableOpacity
          style={styles.preferenceRow}
          onPress={toggleTheme}
          activeOpacity={0.7}
        >
          <View style={styles.prefLeft}>
            <View style={styles.infoIconWrap}>
              {isDark ? (
                <Moon size={16} color={Colors.neonAmber} />
              ) : (
                <Sun size={16} color={Colors.blue600} />
              )}
            </View>
            <View>
              <Text style={[styles.prefTitle, { color: colors.text }]}>
                {t('accountAppTheme')}
              </Text>
              <Text style={[styles.prefSub, { color: colors.textMuted }]}>
                {isDark ? t('accountDarkMode') : t('accountLightMode')}
              </Text>
            </View>
          </View>
          <View
            style={[
              styles.themeToggleBadge,
              {
                backgroundColor: isDark
                  ? 'rgba(245, 158, 11, 0.16)'
                  : '#EFF6FF',
              },
            ]}
          >
            <Text
              style={[
                styles.themeToggleBadgeText,
                { color: isDark ? Colors.neonAmber : Colors.blue600 },
              ]}
            >
              {t('toggle')}
            </Text>
          </View>
        </TouchableOpacity>

        <View style={[styles.rowDivider, { backgroundColor: colors.divider }]} />

        <View style={styles.preferenceRow}>
          <View style={styles.prefLeft}>
            <View style={styles.infoIconWrap}>
              <Languages size={16} color={isDark ? Colors.neonAmber : Colors.blue600} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.prefTitle, { color: colors.text }]}>
                {t('accountAppLanguage')}
              </Text>
              <Text style={[styles.prefSub, { color: colors.textMuted }]}>
                {isKannada ? t('accountLangKannada') : t('accountLangEnglish')}
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <TouchableOpacity
              onPress={() => setLanguage('en')}
              activeOpacity={0.75}
              style={[
                styles.themeToggleBadge,
                {
                  backgroundColor: !isKannada
                    ? isDark
                      ? 'rgba(245, 158, 11, 0.24)'
                      : '#DBEAFE'
                    : isDark
                    ? 'rgba(255, 255, 255, 0.06)'
                    : '#F1F5F9',
                  borderWidth: 1,
                  borderColor: !isKannada
                    ? isDark
                      ? Colors.neonAmber
                      : Colors.blue600
                    : 'transparent',
                },
              ]}
            >
              <Text
                style={[
                  styles.themeToggleBadgeText,
                  {
                    color: !isKannada
                      ? isDark
                        ? Colors.neonAmber
                        : Colors.blue700
                      : colors.textMuted,
                  },
                ]}
              >
                English
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setLanguage('kn')}
              activeOpacity={0.75}
              style={[
                styles.themeToggleBadge,
                {
                  backgroundColor: isKannada
                    ? isDark
                      ? 'rgba(245, 158, 11, 0.24)'
                      : '#DBEAFE'
                    : isDark
                    ? 'rgba(255, 255, 255, 0.06)'
                    : '#F1F5F9',
                  borderWidth: 1,
                  borderColor: isKannada
                    ? isDark
                      ? Colors.neonAmber
                      : Colors.blue600
                    : 'transparent',
                },
              ]}
            >
              <Text
                style={[
                  styles.themeToggleBadgeText,
                  {
                    color: isKannada
                      ? isDark
                        ? Colors.neonAmber
                        : Colors.blue700
                      : colors.textMuted,
                  },
                ]}
              >
                ಕನ್ನಡ
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Requirement 3: Move Logout button securely inside the Account page */}
      <View style={styles.signOutBox}>
        <TouchableOpacity
          style={styles.signOutBtn}
          onPress={handleConfirmSignOut}
          activeOpacity={0.8}
        >
          <LogOut size={18} color="#FFF" />
          <Text style={styles.signOutBtnText}>{t('accountSignOutBtn')}</Text>
        </TouchableOpacity>
        <Text style={[styles.signOutNotice, { color: colors.textMuted }]}>
          {t('accountSignOutNotice')}
        </Text>
      </View>

      {/* App Branding */}
      <View style={styles.footerBrand}>
        <Flame size={14} color={Colors.neonAmber} />
        <Text style={[styles.footerText, { color: colors.textMuted }]}>
          {t('appName')} v{CURRENT_APP_VERSION} — {t('accountFooterSuffix')}
        </Text>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  contentContainer: {
    padding: 16,
    paddingBottom: 24,
  },
  profileHeaderCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 3,
  },
  avatarWrap: {
    position: 'relative',
    marginBottom: 12,
  },
  avatarImg: {
    width: 72,
    height: 72,
    borderRadius: 36,
  },
  initialsAvatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(245, 158, 11, 0.25)',
    borderWidth: 2,
    borderColor: Colors.neonAmber,
    justifyContent: 'center',
    alignItems: 'center',
  },
  initialsText: {
    fontSize: 24,
    fontWeight: '800',
    color: Colors.neonAmber,
  },
  activeDot: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: Colors.neonEmerald,
    borderWidth: 2,
    borderColor: '#111827',
  },
  profileName: {
    fontSize: 20,
    fontWeight: '800',
    marginBottom: 6,
    letterSpacing: -0.3,
  },
  roleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 14,
    borderWidth: 1,
  },
  roleBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 8,
    marginLeft: 4,
  },
  infoGroup: {
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 16,
    marginBottom: 20,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 14,
  },
  infoIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  infoTextWrap: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 2,
  },
  infoValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  rowDivider: {
    height: 1,
  },
  preferenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  prefLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  prefTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 2,
  },
  prefSub: {
    fontSize: 11,
  },
  themeToggleBadge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 10,
  },
  themeToggleBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  signOutBox: {
    marginTop: 6,
    marginBottom: 20,
    alignItems: 'center',
  },
  signOutBtn: {
    width: '100%',
    backgroundColor: Colors.rose600,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 16,
    shadowColor: Colors.rose600,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 4,
  },
  signOutBtnText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  signOutNotice: {
    fontSize: 11,
    marginTop: 8,
    textAlign: 'center',
    paddingHorizontal: 20,
  },
  footerBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: 10,
  },
  footerText: {
    fontSize: 10,
    fontWeight: '600',
  },
});

