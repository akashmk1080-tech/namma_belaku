import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Image,
  Animated,
  Easing,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSignIn } from '@clerk/clerk-expo';
import { Colors } from '../theme/colors';
import { useTheme } from '../theme/ThemeContext';
import { ThemeToggleBtn } from '../components/ThemeToggleBtn';
import { LanguageToggleBtn } from '../components/LanguageToggleBtn';
import { useLanguage } from '../i18n/LanguageContext';
import { UserRole } from '../services/issuesService';
import { supabase } from '../lib/supabaseClient';
import { saveUserSession } from '../services/sessionService';
import { showAlert } from '../utils/alert';

const Alert = { alert: showAlert };
import {
  Flame,
  Lock,
  Mail,
  Building2,
  Zap,
  ArrowRight,
  User,
  Eye,
  EyeOff,
  KeyRound,
  CheckCircle2,
  Smartphone,
} from 'lucide-react-native';
import { StreetlightBackground } from '../components/StreetlightBackground';
import Svg, { Defs, LinearGradient, Stop, Rect } from 'react-native-svg';

interface LoginScreenProps {
  onSwitchToSignUp: () => void;
  onLoginSuccess?: (role: UserRole, userProfile?: any) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onSwitchToSignUp,
  onLoginSuccess,
}) => {
  const { signIn, setActive, isLoaded } = useSignIn();
  const { isDark, colors } = useTheme();
  const { t } = useLanguage();

  const [selectedRole, setSelectedRole] = useState<UserRole>('PUBLIC');
  const [authMethod, setAuthMethod] = useState<'OTP' | 'PASSWORD'>('OTP');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // OTP Login states
  const [otpSent, setOtpSent] = useState(false);
  const [otpStrategy, setOtpStrategy] = useState<'email_code' | 'phone_code'>('email_code');
  const [otpCode, setOtpCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const notify = (title: string, message: string, type: 'error' | 'success' = 'error') => {
    setStatusBanner({ type, text: `${title}: ${message}` });
    if (Platform.OS !== 'web') {
      Alert.alert(title, message);
    }
  };

  // Cinematic "Opening from Shade" animation when splash screen transitions
  const shadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(shadeAnim, {
      toValue: 1,
      duration: 850,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
      delay: 150,
    }).start();
  }, [shadeAnim]);

  const cardTranslateY = shadeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [48, 0],
  });

  const cardScale = shadeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.93, 1.0],
  });

  const cardOpacity = shadeAnim.interpolate({
    inputRange: [0, 0.25, 1],
    outputRange: [0, 0.45, 1],
  });

  const shadeCoverOpacity = shadeAnim.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [1, 0.25, 0],
  });

  const brandOpacity = shadeAnim.interpolate({
    inputRange: [0, 0.35, 1],
    outputRange: [0, 0.3, 1],
  });

  // Step 1: Send OTP to Email or Phone via Clerk
  const handleSendLoginOtp = async () => {
    if (!isLoaded) return;
    const cleanId = identifier.trim();
    if (!cleanId) {
      notify('Missing Input', 'Please enter your registered email address or phone number.');
      return;
    }

    setLoading(true);
    try {
      const { supportedFirstFactors } = await signIn.create({
        identifier: cleanId,
      });

      const phoneFactor: any = supportedFirstFactors?.find(
        (factor: any) => factor.strategy === 'phone_code'
      );
      const emailFactor: any = supportedFirstFactors?.find(
        (factor: any) => factor.strategy === 'email_code'
      );

      if (phoneFactor) {
        await signIn.prepareFirstFactor({
          strategy: 'phone_code',
          phoneNumberId: phoneFactor.phoneNumberId,
        });
        setOtpStrategy('phone_code');
        setOtpSent(true);
        Alert.alert('OTP Sent', `A verification code was sent via SMS to ${cleanId}.`);
      } else if (emailFactor) {
        await signIn.prepareFirstFactor({
          strategy: 'email_code',
          emailAddressId: emailFactor.emailAddressId,
        });
        setOtpStrategy('email_code');
        setOtpSent(true);
        Alert.alert('OTP Sent', `A 6-digit verification code was emailed to ${cleanId}.`);
      } else {
        await signIn.prepareFirstFactor({
          strategy: 'email_code',
        } as any);
        setOtpStrategy('email_code');
        setOtpSent(true);
        Alert.alert('OTP Sent', `Verification code sent to ${cleanId}.`);
      }
    } catch (err: any) {
      console.warn('Send OTP error:', err);
      const msg = err.errors?.[0]?.message || 'Could not send OTP. Please check your email/phone or sign in with password.';
      Alert.alert('OTP Delivery Failed', msg);
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Verify Clerk OTP and IMMEDIATELY REDIRECT TO HOME SCREEN
  const handleVerifyLoginOtp = async () => {
    if (!isLoaded) return;
    const cleanCode = otpCode.trim();
    if (!cleanCode) {
      Alert.alert('Missing Code', 'Please enter the 6-digit OTP verification code.');
      return;
    }

    setLoading(true);
    try {
      const result = await signIn.attemptFirstFactor({
        strategy: otpStrategy,
        code: cleanCode,
      });

      if (result.status === 'complete') {
        const cleanId = identifier.trim().toLowerCase();
        let matchedUser: any = null;

        // Query database to get synchronized role and profile
        try {
          const { data: dbUser } = await supabase
            .from('users')
            .select('*')
            .or(`email.ilike.${cleanId},phone.eq.${cleanId}`)
            .maybeSingle();
          matchedUser = dbUser;
        } catch (dbErr) {
          console.warn('Supabase profile query notice:', dbErr);
        }

        const activeRole = (matchedUser?.role as UserRole) || selectedRole;

        const sessionUser = {
          id: matchedUser?.id || result.createdSessionId || `user_${Date.now()}`,
          fullName:
            matchedUser?.name ||
            matchedUser?.full_name ||
            (cleanId.includes('@') ? cleanId.split('@')[0] : 'Citizen User'),
          email: matchedUser?.email || (cleanId.includes('@') ? cleanId : null),
          phone: matchedUser?.phone || (!cleanId.includes('@') ? cleanId : null),
          role: activeRole,
          ward: matchedUser?.ward || 'Ward 112 - Indiranagar',
          department: matchedUser?.department,
          imageUrl: matchedUser?.avatar_url || matchedUser?.image_url,
          authMethod: 'OTP' as const,
          savedAt: Date.now(),
        };

        await saveUserSession(sessionUser);

        if (onLoginSuccess) {
          onLoginSuccess(activeRole, matchedUser || sessionUser);
        }

        await setActive({ session: result.createdSessionId });
      } else {
        Alert.alert('Verification Incomplete', `Clerk status: ${result.status}. Please check code and retry.`);
      }
    } catch (err: any) {
      console.warn('Verify OTP error:', err);
      const msg = err.errors?.[0]?.message || 'Invalid or expired OTP code. Please check and re-enter.';
      Alert.alert('Verification Failed', msg);
    } finally {
      setLoading(false);
    }
  };

  // Password Sign-in with Supabase Database Verification (min 8 chars)
  const handlePasswordSignIn = async () => {
    const cleanId = identifier.trim().toLowerCase();
    const cleanPwd = password.trim();

    if (!cleanId || !cleanPwd) {
      Alert.alert('Missing Fields', 'Please enter your email/phone and password.');
      return;
    }

    if (cleanPwd.length < 8) {
      Alert.alert('Invalid Password', 'Password must be at least 8 characters long.');
      return;
    }

    setLoading(true);
    try {
      // 1. Verify credentials directly in Supabase database
      const { data: dbUser, error: dbErr } = await supabase
        .from('users')
        .select('*')
        .or(`email.ilike.${cleanId},phone.eq.${cleanId}`)
        .maybeSingle();

      if (dbUser && dbUser.password) {
        if (dbUser.password !== cleanPwd) {
          notify('Incorrect Password', 'The password you entered does not match our records. Please check and retry.');
          setLoading(false);
          return;
        }
      }

      const activeUserRole: UserRole = (dbUser?.role as UserRole) || selectedRole;

      // 2. Synchronize Clerk session if available
      if (isLoaded) {
        try {
          const clerkSafePwd = `${cleanPwd}_BelakuApp#99!`;
          let signInResult;
          try {
            signInResult = await signIn.create({
              identifier: cleanId,
              password: clerkSafePwd,
            });
          } catch {
            // fallback to raw password if user originally registered with raw
            signInResult = await signIn.create({
              identifier: cleanId,
              password: cleanPwd,
            });
          }

          if (signInResult?.status === 'complete') {
            await setActive({ session: signInResult.createdSessionId });
          }
        } catch (clerkErr) {
          console.warn('Clerk sync note during password login:', clerkErr);
        }
      }

      // 3. Immediately transition into the home dashboard and persist session
      const sessionUser = {
        id: dbUser?.id || `user_${Date.now()}`,
        fullName:
          dbUser?.name ||
          dbUser?.full_name ||
          (cleanId.includes('@') ? cleanId.split('@')[0] : 'Citizen User'),
        email: dbUser?.email || (cleanId.includes('@') ? cleanId : null),
        phone: dbUser?.phone || (!cleanId.includes('@') ? cleanId : null),
        role: activeUserRole,
        ward: dbUser?.ward || 'Ward 112 - Indiranagar',
        department: dbUser?.department,
        imageUrl: dbUser?.avatar_url || dbUser?.image_url,
        authMethod: 'PASSWORD' as const,
        savedAt: Date.now(),
      };

      await saveUserSession(sessionUser);

      if (onLoginSuccess) {
        onLoginSuccess(activeUserRole, dbUser || sessionUser);
      }
    } catch (err: any) {
      console.warn('Sign In error:', err);
      const msg = err.errors?.[0]?.message || 'Sign in failed. Please verify your credentials.';
      notify('Sign In Failed', msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <StreetlightBackground isDark={isDark}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        {/* Top Header with Language & Theme Switcher */}
        <View style={styles.topHeaderBar}>
          <View style={styles.topHeaderLeft}>
            <Flame size={16} color={Colors.neonAmber} />
            <Text style={[styles.topHeaderText, { color: isDark ? '#E2E8F0' : colors.textSecondary }]}>
              {t('appPortal')}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <LanguageToggleBtn />
            <ThemeToggleBtn />
          </View>
        </View>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 20 : 0}
          style={styles.container}
        >
          <ScrollView
            contentContainerStyle={[
              styles.scrollContent,
              { width: '100%', maxWidth: 480, alignSelf: 'center' },
            ]}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets={true}
            showsVerticalScrollIndicator={false}
          >
            {/* Brand Header */}
            <Animated.View style={[styles.brandHero, { opacity: brandOpacity }]}>
              <View style={styles.logoCircle}>
                <Flame size={38} color="#FFF" />
              </View>
              <Text style={[styles.titleKannada, { color: isDark ? '#FDE68A' : colors.primary }]}>ನಮ್ಮ ಬೆಳಕು</Text>
              <Text style={[styles.titleEnglish, { color: isDark ? '#FFFFFF' : colors.text }]}>{t('appName')}</Text>
              <Text style={[styles.tagline, { color: isDark ? '#E2E8F0' : colors.textSecondary }]}>
                {t('loginSubtitle')}
              </Text>
              <View style={[styles.govTag, { backgroundColor: isDark ? 'rgba(245, 158, 11, 0.25)' : Colors.amber100 }]}>
                <Text style={[styles.govTagText, { color: isDark ? Colors.amber300 : Colors.amber800 }]}>
                  BESCOM • BBMP OFFICIAL CIVIC PLATFORM
                </Text>
              </View>
            </Animated.View>

            {/* Auth Card — opens from the shade into the illuminated streetlight pool */}
            <Animated.View
              style={[
                styles.card,
                {
                  backgroundColor: isDark ? 'rgba(15, 23, 42, 0.88)' : 'rgba(255, 255, 255, 0.94)',
                  borderColor: isDark ? 'rgba(245, 158, 11, 0.35)' : 'rgba(226, 232, 240, 0.85)',
                  borderTopColor: '#FDE68A',
                  borderRightColor: isDark ? 'rgba(251, 191, 36, 0.65)' : 'rgba(251, 191, 36, 0.5)',
                  shadowColor: '#F59E0B',
                  shadowOpacity: isDark ? 0.45 : 0.22,
                  opacity: cardOpacity,
                  transform: [
                    { translateY: cardTranslateY },
                    { scale: cardScale },
                  ],
                },
              ]}
            >
              {/* Streetlight light falling across the top-right of the card */}
              <View style={StyleSheet.absoluteFill} pointerEvents="none">
                <Svg width="100%" height="100%">
                  <Defs>
                    <LinearGradient id="cardStreetlightFall" x1="1" y1="0" x2="0.15" y2="0.6">
                      <Stop offset="0%" stopColor="#FEF08A" stopOpacity={isDark ? 0.24 : 0.28} />
                      <Stop offset="35%" stopColor="#F59E0B" stopOpacity={isDark ? 0.10 : 0.12} />
                      <Stop offset="100%" stopColor="#F59E0B" stopOpacity={0.0} />
                    </LinearGradient>
                  </Defs>
                  <Rect x="0" y="0" width="100%" height="100%" fill="url(#cardStreetlightFall)" />
                </Svg>
              </View>

              {/* Shade shroud that dissolves as the card emerges from the shade */}
              <Animated.View
                style={[
                  StyleSheet.absoluteFill,
                  {
                    backgroundColor: isDark ? '#060B17' : '#1E293B',
                    opacity: shadeCoverOpacity,
                    borderRadius: 24,
                  },
                ]}
                pointerEvents="none"
              />

            <Text style={[styles.roleHeader, { color: isDark ? '#E2E8F0' : colors.textSecondary }]}>SELECT CIVIC PORTAL</Text>

            {/* Role Selection Tabs */}
            <View style={styles.roleTabRow}>
              <TouchableOpacity
                style={[styles.roleTab, selectedRole === 'PUBLIC' && styles.roleTabActive]}
                onPress={() => setSelectedRole('PUBLIC')}
              >
                <User
                  size={16}
                  color={selectedRole === 'PUBLIC' ? Colors.amber700 : Colors.slate500}
                />
                  <Text
                    style={[
                      styles.roleTabText,
                      selectedRole === 'PUBLIC' && styles.roleTabTextActive,
                    ]}
                  >
                    {t('signUpRoleCitizen')}
                  </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.roleTab, selectedRole === 'BBMP' && styles.roleTabActive]}
                onPress={() => setSelectedRole('BBMP')}
              >
                <Building2
                  size={16}
                  color={selectedRole === 'BBMP' ? Colors.blue700 : Colors.slate500}
                />
                <Text
                  style={[
                    styles.roleTabText,
                    selectedRole === 'BBMP' && styles.roleTabTextActive,
                  ]}
                >
                  BBMP
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.roleTab, selectedRole === 'KEB' && styles.roleTabActive]}
                onPress={() => setSelectedRole('KEB')}
              >
                <Zap
                  size={16}
                  color={selectedRole === 'KEB' ? Colors.rose600 : Colors.slate500}
                />
                <Text
                  style={[
                    styles.roleTabText,
                    selectedRole === 'KEB' && styles.roleTabTextActive,
                  ]}
                >
                  KEB
                </Text>
              </TouchableOpacity>
            </View>

            {/* Sign-in Method Switcher: OTP vs Password */}
            <View style={[styles.methodSwitcher, { backgroundColor: isDark ? 'rgba(30, 41, 59, 0.85)' : Colors.slate100 }]}>
              <TouchableOpacity
                style={[
                  styles.methodBtn,
                  authMethod === 'OTP' && [
                    styles.methodBtnActive,
                    { backgroundColor: isDark ? 'rgba(15, 23, 42, 0.95)' : Colors.white },
                  ],
                ]}
                onPress={() => {
                  setAuthMethod('OTP');
                  setOtpSent(false);
                }}
              >
                <KeyRound size={13} color={authMethod === 'OTP' ? (isDark ? Colors.amber400 : Colors.slate900) : Colors.slate500} />
                <Text
                  style={[
                    styles.methodBtnText,
                    authMethod === 'OTP' && [
                      styles.methodBtnTextActive,
                      { color: isDark ? Colors.amber400 : Colors.slate900 },
                    ],
                  ]}
                >
                  OTP Sign In
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.methodBtn,
                  authMethod === 'PASSWORD' && [
                    styles.methodBtnActive,
                    { backgroundColor: isDark ? 'rgba(15, 23, 42, 0.95)' : Colors.white },
                  ],
                ]}
                onPress={() => setAuthMethod('PASSWORD')}
              >
                <Lock size={13} color={authMethod === 'PASSWORD' ? (isDark ? Colors.amber400 : Colors.slate900) : Colors.slate500} />
                <Text
                  style={[
                    styles.methodBtnText,
                    authMethod === 'PASSWORD' && [
                      styles.methodBtnTextActive,
                      { color: isDark ? Colors.amber400 : Colors.slate900 },
                    ],
                  ]}
                >
                  Password Login
                </Text>
              </TouchableOpacity>
            </View>

            {/* Form */}
            {statusBanner && (
              <View
                style={{
                  padding: 10,
                  borderRadius: 10,
                  marginBottom: 12,
                  backgroundColor:
                    statusBanner.type === 'error'
                      ? 'rgba(225, 29, 72, 0.16)'
                      : 'rgba(16, 185, 129, 0.16)',
                  borderWidth: 1,
                  borderColor:
                    statusBanner.type === 'error' ? Colors.rose600 : Colors.emerald600,
                }}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '600',
                    color: statusBanner.type === 'error' ? '#FDA4AF' : '#6EE7B7',
                  }}
                >
                  {statusBanner.text}
                </Text>
              </View>
            )}
            <View style={styles.form}>
              <View style={styles.inputWrap}>
                <Mail size={18} color={isDark ? Colors.amber400 : Colors.slate400} style={styles.inputIcon} />
                <TextInput
                  style={[
                    styles.inputWithIcon,
                    {
                      backgroundColor: isDark ? 'rgba(30, 41, 59, 0.85)' : Colors.slate50,
                      color: colors.text,
                      borderColor: isDark ? 'rgba(71, 85, 105, 0.6)' : Colors.slate200,
                    },
                  ]}
                  placeholder="Registered Email or Phone Number"
                  value={identifier}
                  onChangeText={setIdentifier}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  placeholderTextColor={isDark ? '#94A3B8' : Colors.slate400}
                  editable={!otpSent}
                />
              </View>

              {authMethod === 'OTP' ? (
                <>
                  {otpSent ? (
                    <View style={styles.otpBlock}>
                      <View style={styles.otpNoticeBox}>
                        <CheckCircle2 size={16} color={Colors.emerald600} />
                        <Text style={styles.otpNoticeText}>
                          Enter 6-digit OTP sent to{' '}
                          <Text style={{ fontWeight: '700' }}>{identifier}</Text>
                        </Text>
                      </View>

                      <View style={styles.inputWrap}>
                        <KeyRound size={18} color={isDark ? Colors.amber400 : Colors.slate400} style={styles.inputIcon} />
                        <TextInput
                          style={[
                            styles.inputWithIcon,
                            styles.otpInput,
                            {
                              backgroundColor: isDark ? 'rgba(30, 41, 59, 0.85)' : Colors.slate50,
                              color: colors.text,
                              borderColor: isDark ? 'rgba(71, 85, 105, 0.6)' : Colors.slate200,
                            },
                          ]}
                          placeholder="• • • • • •"
                          value={otpCode}
                          onChangeText={(v) => setOtpCode(v.replace(/[^0-9]/g, ''))}
                          keyboardType="number-pad"
                          maxLength={6}
                          autoFocus
                          placeholderTextColor={isDark ? '#94A3B8' : Colors.slate300}
                        />
                      </View>

                      <TouchableOpacity
                        style={styles.signInBtn}
                        onPress={handleVerifyLoginOtp}
                        disabled={loading}
                        activeOpacity={0.85}
                      >
                        {loading ? (
                          <ActivityIndicator color={Colors.white} />
                        ) : (
                          <View style={styles.btnRow}>
                            <Text style={styles.signInBtnText}>Verify OTP & Open Dashboard</Text>
                            <ArrowRight size={18} color={Colors.white} />
                          </View>
                        )}
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.resendBtn}
                        onPress={() => {
                          setOtpSent(false);
                          setOtpCode('');
                        }}
                      >
                        <Text style={[styles.resendText, { color: isDark ? Colors.amber400 : Colors.blue600 }]}>
                          Change Email/Phone or Resend Code
                        </Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <TouchableOpacity
                      style={styles.signInBtn}
                      onPress={handleSendLoginOtp}
                      disabled={loading}
                      activeOpacity={0.85}
                    >
                      {loading ? (
                        <ActivityIndicator color={Colors.white} />
                      ) : (
                        <View style={styles.btnRow}>
                          <Text style={styles.signInBtnText}>Send Verification Code</Text>
                          <ArrowRight size={18} color={Colors.white} />
                        </View>
                      )}
                    </TouchableOpacity>
                  )}
                </>
              ) : (
                <>
                  <View style={styles.inputWrap}>
                    <Lock size={18} color={isDark ? Colors.amber400 : Colors.slate400} style={styles.inputIcon} />
                    <TextInput
                      style={[
                        styles.inputWithIcon,
                        styles.passwordInput,
                        {
                          backgroundColor: isDark ? 'rgba(30, 41, 59, 0.85)' : Colors.slate50,
                          color: colors.text,
                          borderColor: isDark ? 'rgba(71, 85, 105, 0.6)' : Colors.slate200,
                        },
                      ]}
                      placeholder="Password (min 8 chars)"
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry={!showPassword}
                      placeholderTextColor={isDark ? '#94A3B8' : Colors.slate400}
                    />
                    <TouchableOpacity
                      style={styles.eyeBtn}
                      onPress={() => setShowPassword(!showPassword)}
                    >
                      {showPassword ? (
                        <EyeOff size={18} color={Colors.slate500} />
                      ) : (
                        <Eye size={18} color={Colors.slate500} />
                      )}
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    style={styles.signInBtn}
                    onPress={handlePasswordSignIn}
                    disabled={loading}
                    activeOpacity={0.85}
                  >
                    {loading ? (
                      <ActivityIndicator color={Colors.white} />
                    ) : (
                      <View style={styles.btnRow}>
                        <Text style={styles.signInBtnText}>
                          {t('loginSignInBtn')} ({selectedRole === 'PUBLIC' ? t('signUpRoleCitizen') : selectedRole})
                        </Text>
                        <ArrowRight size={18} color={Colors.white} />
                      </View>
                    )}
                  </TouchableOpacity>
                </>
              )}

              <View style={styles.switchRow}>
                <Text style={[styles.switchPrompt, { color: isDark ? '#94A3B8' : Colors.slate500 }]}>
                  {t('loginNoAccount')}{' '}
                </Text>
                <TouchableOpacity onPress={onSwitchToSignUp}>
                  <Text style={[styles.switchLink, { color: Colors.amber500 }]}>{t('loginSignUpLink')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </StreetlightBackground>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 60,
    flexGrow: 1,
  },
  brandHero: {
    alignItems: 'center',
    marginBottom: 20,
  },
  logoCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: Colors.amber500,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.amber500,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 6,
    marginBottom: 10,
  },
  titleKannada: {
    fontSize: 28,
    fontWeight: '800',
    color: Colors.slate900,
    letterSpacing: -0.5,
    textShadowColor: 'rgba(0, 0, 0, 0.35)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  titleEnglish: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.amber600,
    letterSpacing: 1,
    marginTop: 2,
    textShadowColor: 'rgba(0, 0, 0, 0.25)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  tagline: {
    fontSize: 13,
    color: Colors.slate500,
    marginTop: 4,
    textAlign: 'center',
  },
  govTag: {
    backgroundColor: Colors.amber100,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    marginTop: 10,
  },
  govTagText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.amber800,
    letterSpacing: 0.5,
  },
  card: {
    backgroundColor: Colors.white,
    borderRadius: 24,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    padding: 22,
    borderWidth: 1.5,
    borderColor: Colors.slate200,
    borderTopColor: '#FDE68A',
    borderTopWidth: 2.5,
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 8,
    position: 'relative',
    overflow: 'hidden',
  },
  roleHeader: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.slate500,
    letterSpacing: 1,
    marginBottom: 10,
    textAlign: 'center',
  },
  roleTabRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  roleTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 10,
    backgroundColor: Colors.slate100,
    gap: 6,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  roleTabActive: {
    backgroundColor: Colors.white,
    borderColor: Colors.amber500,
    shadowColor: Colors.slate900,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  roleTabText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.slate600,
  },
  roleTabTextActive: {
    color: Colors.slate900,
    fontWeight: '700',
  },
  methodSwitcher: {
    flexDirection: 'row',
    backgroundColor: Colors.slate100,
    borderRadius: 10,
    padding: 4,
    marginBottom: 16,
  },
  methodBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    borderRadius: 8,
    gap: 6,
  },
  methodBtnActive: {
    backgroundColor: Colors.white,
    shadowColor: Colors.slate900,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 1,
  },
  methodBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.slate500,
  },
  methodBtnTextActive: {
    color: Colors.slate900,
    fontWeight: '700',
  },
  form: {
    gap: 14,
  },
  inputWrap: {
    position: 'relative',
    justifyContent: 'center',
  },
  inputIcon: {
    position: 'absolute',
    left: 14,
    zIndex: 1,
  },
  inputWithIcon: {
    backgroundColor: Colors.slate50,
    borderWidth: 1,
    borderColor: Colors.slate200,
    borderRadius: 12,
    paddingVertical: 12,
    paddingLeft: 42,
    paddingRight: 16,
    fontSize: 14,
    color: Colors.slate900,
  },
  otpInput: {
    fontSize: 18,
    letterSpacing: 6,
    fontWeight: '700',
    textAlign: 'center',
    paddingLeft: 42,
  },
  passwordInput: {
    paddingRight: 46,
  },
  eyeBtn: {
    position: 'absolute',
    right: 14,
    padding: 4,
  },
  otpBlock: {
    gap: 12,
  },
  otpNoticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.emerald50,
    borderWidth: 1,
    borderColor: Colors.emerald200,
    padding: 10,
    borderRadius: 10,
  },
  otpNoticeText: {
    fontSize: 12,
    color: Colors.emerald800,
    flex: 1,
  },
  resendBtn: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  resendText: {
    fontSize: 12,
    color: Colors.blue600,
    fontWeight: '600',
  },
  signInBtn: {
    backgroundColor: Colors.amber600,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    shadowColor: Colors.amber600,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  btnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  signInBtnText: {
    color: Colors.white,
    fontSize: 15,
    fontWeight: '700',
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 6,
  },
  switchPrompt: {
    fontSize: 13,
    color: Colors.slate500,
  },
  switchLink: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.amber600,
  },
  topHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 6,
  },
  topHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  topHeaderText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
});
