import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';

import { VehicleForm } from '@/components/VehicleForm';
import { OnboardingProgress, SkipButton } from '@/components/OnboardingProgress';
import { createVehicleAndRefresh } from '@/hooks/vehicle-mutations';
import { vehiclesApi } from '@/api/endpoints';
import { useAuthStore } from '@/store/auth.store';
import { colors } from '@/theme';

export default function OnboardingVehicle() {
  const queryClient = useQueryClient();
  const setOnboardingStep = useAuthStore((s) => s.setOnboardingStep);

  const finish = async (step: string, route: string) => {
    await setOnboardingStep(step);
    router.push(route as never);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <OnboardingProgress step={2} />
        <Text style={styles.title}>Tell us about your ride</Text>
        <Text style={styles.subtitle}>We&apos;ll customize service packages and pricing for your exact vehicle. You can skip and add it later.</Text>

        <VehicleForm
          submitLabel="Continue to Address"
          onSubmit={async (data) => {
            await createVehicleAndRefresh(queryClient, vehiclesApi, data);
            await finish('address', '/onboarding/address');
          }}
        />

        <SkipButton label="Skip for now" onPress={() => void finish('address', '/onboarding/address')} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  content: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 32 },
  title: { fontSize: 20, fontWeight: '800', color: colors.textPrimary, letterSpacing: -0.3 },
  subtitle: { fontSize: 12, color: colors.textSecondary, marginTop: 4, marginBottom: 20, lineHeight: 17 },
});
