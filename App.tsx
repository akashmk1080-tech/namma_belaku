import React, { useState, useEffect } from 'react';
import { View, StyleSheet, ActivityIndicator, AppState, AppStateStatus } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ClerkProvider, useAuth, useUser } from '@clerk/clerk-expo';
import { tokenCache } from './src/lib/tokenCache';
import { supabase } from './src/lib/supabaseClient';
import { UserRole } from './src/services/issuesService';
import {
  saveUserSession,
  getUserSession,
  clearUserSession,
  updateUserSession,
} from './src/services/sessionService';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { LanguageProvider } from './src/i18n/LanguageContext';
import { LoginScreen } from './src/screens/LoginScreen';
import { SignUpScreen } from './src/screens/SignUpScreen';
import { CitizenDashboard } from './src/screens/CitizenDashboard';
import { OfficerDashboard } from './src/screens/OfficerDashboard';
import { Colors } from './src/theme/colors';
import { StreetlightBackground } from './src/components/StreetlightBackground';
import { checkForAppUpdate, AppRelease } from './src/services/updateService';
import { UpdateModal } from './src/components/UpdateModal';
import { AppSplashScreen } from './src/components/AppSplashScreen';

const publishableKey =
  process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ||
  'pk_test_cHJvdmVuLWRpbmdvLTg1Ny5jbGVyay5hY2NvdW50cy5kZXYk';

interface ActiveProfile {
  id: string;
  fullName: string;
  primaryEmailAddress?: { emailAddress: string } | null;
  role: UserRole;
  ward: string;
  department?: string;
  imageUrl?: string;
}

function AppContent() {
  const { isSignedIn, isLoaded, userId, signOut, getToken } = useAuth();
  const { user } = useUser();
  const { isDark, colors } = useTheme();

  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [splashVisible, setSplashVisible] = useState(true);
  const [authView, setAuthView] = useState<'LOGIN' | 'SIGNUP'>('SIGNUP');
  const [selectedRoleOverride, setSelectedRoleOverride] = useState<UserRole | null>(null);
  const [supabaseRole, setSupabaseRole] = useState<UserRole | null>(null);
  const [databaseUserProfile, setDatabaseUserProfile] = useState<ActiveProfile | null>(null);
  const [clerkToken, setClerkToken] = useState<string | null>(null);
  const [updateRelease, setUpdateRelease] = useState<AppRelease | null>(null);
  const [showUpdateModal, setShowUpdateModal] = useState(false);

  // Active in-app update detector: Realtime broadcast, foreground resume, and periodic checks
  useEffect(() => {
    let isMounted = true;

    async function checkUpdates() {
      try {
        const result = await checkForAppUpdate();
        if (isMounted && result.updateAvailable && result.release) {
          setUpdateRelease(result.release);
          setShowUpdateModal(true);
        }
      } catch (err) {
        console.warn('[App] Update check error:', err);
      }
    }

    // 1. Initial check on mount
    checkUpdates();

    // 2. Realtime listener: triggers instantly when an update is published/updated in Supabase
    const channel = supabase
      .channel('realtime_active_app_updates')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'app_releases' },
        (payload) => {
          console.log('[Realtime] App release change broadcast received:', payload);
          checkUpdates();
        }
      )
      .subscribe();

    // 3. Foreground resume: triggers whenever user unlocks phone or switches back to app
    const appStateSub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        checkUpdates();
      }
    });

    // 4. Periodic polling every 5 minutes while active
    const intervalId = setInterval(checkUpdates, 5 * 60 * 1000);

    return () => {
      isMounted = false;
      channel.unsubscribe();
      appStateSub.remove();
      clearInterval(intervalId);
    };
  }, []);

  // 1. Restore persistent user session from device SecureStore upon app launch
  useEffect(() => {
    let isMounted = true;
    async function restoreSession() {
      try {
        const stored = await getUserSession();
        if (stored && isMounted) {
          const profile: ActiveProfile = {
            id: stored.id,
            fullName: stored.fullName,
            primaryEmailAddress: stored.email ? { emailAddress: stored.email } : null,
            role: stored.role,
            ward: stored.ward,
            department: stored.department,
            imageUrl: stored.imageUrl,
          };
          setDatabaseUserProfile(profile);
          setSelectedRoleOverride(stored.role);

          // Background sync to ensure role/ward are fresh from database
          try {
            const query = supabase.from('users').select('*');
            if (stored.email) {
              query.or(`email.ilike.${stored.email.trim().toLowerCase()},id.eq.${stored.id}`);
            } else {
              query.eq('id', stored.id);
            }
            const { data: dbUser } = await query.maybeSingle();
            if (dbUser && isMounted) {
              const freshRole = (dbUser.role as UserRole) || stored.role;
              const freshProfile: ActiveProfile = {
                id: dbUser.id || stored.id,
                fullName: dbUser.name || dbUser.full_name || stored.fullName,
                primaryEmailAddress: dbUser.email
                  ? { emailAddress: dbUser.email }
                  : profile.primaryEmailAddress,
                role: freshRole,
                ward: dbUser.ward || stored.ward,
                department: dbUser.department || stored.department,
                imageUrl: dbUser.avatar_url || stored.imageUrl,
              };
              setDatabaseUserProfile(freshProfile);
              setSelectedRoleOverride(freshRole);
              updateUserSession({
                fullName: freshProfile.fullName,
                role: freshRole,
                ward: freshProfile.ward,
                department: freshProfile.department,
              });
            }
          } catch (syncErr) {
            console.warn('[Session] Background sync note:', syncErr);
          }
        }
      } catch (err) {
        console.warn('[Session] Restore error:', err);
      } finally {
        if (isMounted) {
          setSessionLoaded(true);
        }
      }
    }
    restoreSession();
    return () => {
      isMounted = false;
    };
  }, []);

  // Fetch Clerk session JWT for Supabase
  useEffect(() => {
    async function loadToken() {
      if (isSignedIn && getToken) {
        try {
          const tok = await getToken({ template: 'supabase' }).catch(() => getToken());
          setClerkToken(tok);
        } catch (e) {
          console.warn('Could not acquire Clerk token for Supabase:', e);
        }
      }
    }
    loadToken();
  }, [isSignedIn, getToken]);

  // Sync role from Supabase users table on sign-in
  useEffect(() => {
    async function fetchSupabaseRole() {
      if (isSignedIn && (userId || user?.id)) {
        try {
          const uid = userId || user?.id;
          const { data } = await supabase
            .from('users')
            .select('role')
            .eq('id', uid)
            .maybeSingle();
          if (data?.role) {
            setSupabaseRole(data.role as UserRole);
          }
        } catch (e) {
          console.warn('Error fetching role from Supabase:', e);
        }
      }
    }
    fetchSupabaseRole();
  }, [isSignedIn, userId, user?.id]);

  // Fallback: If Clerk is signed in but local session wasn't cached yet, persist it
  useEffect(() => {
    async function syncClerkSession() {
      if (!sessionLoaded || databaseUserProfile || !isSignedIn || (!userId && !user?.id)) {
        return;
      }
      try {
        const uid = userId || user?.id || '';
        const emailAddr = user?.primaryEmailAddress?.emailAddress;
        const query = supabase.from('users').select('*');
        if (emailAddr) {
          query.or(`id.eq.${uid},email.ilike.${emailAddr}`);
        } else {
          query.eq('id', uid);
        }
        const { data: dbUser } = await query.maybeSingle();
        const resolvedRole =
          (dbUser?.role as UserRole) ||
          (user?.unsafeMetadata?.role as UserRole) ||
          'PUBLIC';
        const profile: ActiveProfile = {
          id: uid,
          fullName:
            dbUser?.name ||
            dbUser?.full_name ||
            user?.fullName ||
            user?.firstName ||
            'Citizen Reporter',
          primaryEmailAddress: emailAddr ? { emailAddress: emailAddr } : null,
          role: resolvedRole,
          ward:
            dbUser?.ward ||
            (user?.unsafeMetadata?.ward as string) ||
            'Ward 112 - Indiranagar',
          department:
            dbUser?.department ||
            (user?.unsafeMetadata?.department as string) ||
            undefined,
          imageUrl: user?.imageUrl,
        };
        setDatabaseUserProfile(profile);
        setSelectedRoleOverride(resolvedRole);
        await saveUserSession({
          id: profile.id,
          fullName: profile.fullName,
          email: emailAddr || null,
          phone: user?.primaryPhoneNumber?.phoneNumber || null,
          role: resolvedRole,
          ward: profile.ward,
          department: profile.department,
          imageUrl: profile.imageUrl,
          authMethod: 'CLERK',
          savedAt: Date.now(),
        });
      } catch (e) {
        console.warn('[Session] Clerk fallback error:', e);
      }
    }
    syncClerkSession();
  }, [sessionLoaded, databaseUserProfile, isSignedIn, userId, user]);

  const handleRoleSelected = async (role: UserRole, userProfile?: any) => {
    setSelectedRoleOverride(role);
    const profile: ActiveProfile = {
      id: userProfile?.id || userId || user?.id || `user_${Date.now()}`,
      fullName:
        userProfile?.name ||
        userProfile?.full_name ||
        user?.fullName ||
        user?.firstName ||
        (role === 'PUBLIC' ? 'Citizen Reporter' : `${role} Officer`),
      primaryEmailAddress: userProfile?.email
        ? { emailAddress: userProfile.email }
        : user?.primaryEmailAddress
        ? { emailAddress: user.primaryEmailAddress.emailAddress }
        : null,
      role: (userProfile?.role as UserRole) || role,
      ward: userProfile?.ward || (user?.unsafeMetadata?.ward as string) || 'Ward 112 - Indiranagar',
      department: userProfile?.department || (user?.unsafeMetadata?.department as string) || undefined,
      imageUrl: userProfile?.avatar_url || userProfile?.image_url || user?.imageUrl,
    };
    setDatabaseUserProfile(profile);

    try {
      await saveUserSession({
        id: profile.id,
        fullName: profile.fullName,
        email: profile.primaryEmailAddress?.emailAddress || null,
        phone: userProfile?.phone || user?.primaryPhoneNumber?.phoneNumber || null,
        role: profile.role,
        ward: profile.ward,
        department: profile.department,
        imageUrl: profile.imageUrl,
        authMethod: 'PASSWORD',
        savedAt: Date.now(),
      });
    } catch (saveErr) {
      console.warn('[Session] Could not persist session on login:', saveErr);
    }
  };

  const handleSignOut = async () => {
    try {
      await clearUserSession();
    } catch (e) {
      console.warn('[Session] Error clearing session on sign-out:', e);
    }
    setSelectedRoleOverride(null);
    setSupabaseRole(null);
    setDatabaseUserProfile(null);
    if (signOut) {
      await signOut().catch(() => {});
    }
  };

  // Determine user's active role from explicit selection / Supabase / Clerk metadata.
  // Role switcher removed - user cannot switch roles once authenticated!
  const activeRole: UserRole =
    selectedRoleOverride ||
    databaseUserProfile?.role ||
    supabaseRole ||
    (user?.unsafeMetadata?.role as UserRole) ||
    'PUBLIC';

  // 1. Show initial splash screen under SafeAreaView with version badge, update & restart option, and skip option
  if (splashVisible) {
    return (
      <AppSplashScreen
        onFinish={() => {
          setSplashVisible(false);
        }}
      />
    );
  }

  // 2. If splash finished but session is still synchronizing in background
  if (!sessionLoaded || !isLoaded) {
    return (
      <StreetlightBackground isDark={true}>
        <StatusBar style="light" />
        <View style={[styles.container, styles.loadingCenter, { backgroundColor: 'transparent' }]}>
          <ActivityIndicator size="small" color={Colors.amber400} />
        </View>
      </StreetlightBackground>
    );
  }

  // Construct active profile (from database login or Clerk auth)
  let currentProfile: ActiveProfile | null = null;
  if (databaseUserProfile) {
    currentProfile = databaseUserProfile;
  } else if (isSignedIn) {
    const wardFromMeta = (user?.unsafeMetadata?.ward as string) || 'Ward 112 - Indiranagar';
    const deptFromMeta = (user?.unsafeMetadata?.department as string) || undefined;

    currentProfile = {
      id: userId || user?.id || 'authenticated_user',
      fullName:
        user?.fullName ||
        user?.firstName ||
        (activeRole === 'PUBLIC' ? 'Citizen Reporter' : `${activeRole} Officer`),
      primaryEmailAddress: user?.primaryEmailAddress
        ? { emailAddress: user.primaryEmailAddress.emailAddress }
        : null,
      role: activeRole,
      ward: wardFromMeta,
      department: deptFromMeta,
      imageUrl: user?.imageUrl,
    };
  }

  // Not signed in
  if (!currentProfile) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        {authView === 'LOGIN' ? (
          <LoginScreen
            onSwitchToSignUp={() => setAuthView('SIGNUP')}
            onLoginSuccess={handleRoleSelected}
          />
        ) : (
          <SignUpScreen
            onSwitchToLogin={() => setAuthView('LOGIN')}
            onSignUpSuccess={handleRoleSelected}
          />
        )}
        <UpdateModal
          visible={showUpdateModal}
          release={updateRelease}
          onDismiss={() => setShowUpdateModal(false)}
        />
      </View>
    );
  }

  // Authenticated: strictly routes to CitizenDashboard or OfficerDashboard based on the user's role!
  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={styles.desktopShell}>
        {currentProfile.role === 'PUBLIC' ? (
          <CitizenDashboard
            user={currentProfile}
            onSignOut={handleSignOut}
            clerkToken={clerkToken}
          />
        ) : (
          <OfficerDashboard
            user={currentProfile}
            onSignOut={handleSignOut}
            clerkToken={clerkToken}
          />
        )}
      </View>
      <UpdateModal
        visible={showUpdateModal}
        release={updateRelease}
        onDismiss={() => setShowUpdateModal(false)}
      />
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
        <LanguageProvider>
          <ThemeProvider>
            <AppContent />
          </ThemeProvider>
        </LanguageProvider>
      </ClerkProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.slate50,
  },
  desktopShell: {
    flex: 1,
    width: '100%',
    maxWidth: 1120,
    alignSelf: 'center',
  },
  loadingCenter: {
    justifyContent: 'center',
    alignItems: 'center',
  },
});
