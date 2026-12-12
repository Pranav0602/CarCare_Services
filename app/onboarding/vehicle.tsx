import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';

import { VehicleForm } from '@/components/VehicleForm';
import { OnboardingProgress, SkipButton } from '@/components/OnboardingProgress';
import { createVehicleAndRefresh } from '@/hooks/vehicle-mutations';
import { vehiclesApi } from '@/api/endpoints';
import { useAuthStore } from '@/store/auth.store';

export default function OnboardingVehicle() {
  const queryClient = useQueryClient();
  const setOnboardingStep = useAuthStore((s) => s.setOnboardingStep);

  const finish = async (step: string, route: string) => {
    await setOnboardingStep(step);
    router.push(route as never);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.content}>
        <OnboardingProgress step={2} />
        <Text style={styles.title}>Add your vehicle</Text>
        <Text style={styles.subtitle}>Add a vehicle now to book faster. You can skip and add it later.</Text>

        <VehicleForm
          submitLabel="Add vehicle & continue"
          onSubmit={async (data) => {
            await createVehicleAndRefresh(queryClient, vehiclesApi, data);
            await finish('address', '/onboarding/address');
          }}
        />

        <SkipButton label="Skip for now" onPress={() => void finish('address', '/onboarding/address')} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { flexGrow: 1, paddingHorizontal: 24, paddingVertical: 32 },
  title: { fontSize: 24, fontWeight: '700', color: '#111827', marginBottom: 8 },
  subtitle: { fontSize: 14, color: '#6B7280', marginBottom: 20 },
});
