import { useEffect } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuthStore } from '@/store/auth.store';
import { resolvePostAuthRoute, type OnboardingStep } from '@/utils/onboarding';
import { StartupScreen } from '@/components/StartupScreen';
import { colors } from '@/theme';

export default function AppIndex() {
  const router = useRouter();
  const hydrated = useAuthStore((s) => s.hydrated);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const profileLoaded = useAuthStore((s) => s.profileLoaded);
  const onboardingComplete = useAuthStore((s) => s.onboardingComplete);
  const role = useAuthStore((s) => s.role);
  const mustChangePassword = useAuthStore((s) => s.mustChangePassword);
  const garages = useAuthStore((s) => s.garages);
  const accountStatus = useAuthStore((s) => s.accountStatus);
  const logout = useAuthStore((s) => s.logout);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      let resumeStep: OnboardingStep | undefined;
      if (hydrated && isAuthenticated && profileLoaded && !onboardingComplete) {
        const saved = await useAuthStore.getState().getOnboardingStep();
        if (saved === 'name' || saved === 'vehicle' || saved === 'address') resumeStep = saved;
      }
      const route = resolvePostAuthRoute({
        hydrated,
        isAuthenticated,
        profileLoaded,
        profile: { onboardingComplete },
        resumeStep,
        role,
        mustChangePassword,
        garages,
      });
      if (!cancelled && route) router.replace(route as never);
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrated, isAuthenticated, profileLoaded, onboardingComplete, router, role, mustChangePassword, garages]);

  if (hydrated && isAuthenticated && accountStatus && accountStatus !== 'ACTIVE') {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.wrap}>
          <View style={styles.iconWrap}><Ionicons name="lock-closed-outline" size={28} color={colors.danger} /></View>
          <Text style={styles.title}>Account {accountStatus === 'SUSPENDED' ? 'suspended' : 'deactivated'}</Text>
          <Text style={styles.message}>Your account is currently {accountStatus.toLowerCase()}. Please contact CarCare support if you believe this is a mistake.</Text>
          <TouchableOpacity style={styles.signOut} onPress={() => { void logout(); }} accessibilityRole="button">
            <Text style={styles.signOutText}>Sign out</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return <StartupScreen label="Starting CarCare…" />;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 10 },
  iconWrap: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.dangerSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  title: { fontSize: 20, fontWeight: '800', color: colors.textPrimary, textAlign: 'center' },
  message: { fontSize: 14, color: colors.textSecondary, textAlign: 'center', lineHeight: 20 },
  signOut: { marginTop: 12, backgroundColor: colors.brandOrange, borderRadius: 14, paddingHorizontal: 22, paddingVertical: 13 },
  signOutText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});
