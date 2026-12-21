import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { OnboardingProgress, SkipButton } from '@/components/OnboardingProgress';
import { PersistedAddressForm } from '@/components/AddressForm';
import { useAuthStore } from '@/store/auth.store';
import { colors } from '@/theme';

export default function OnboardingAddress() {
  const clearOnboardingStep = useAuthStore((s) => s.clearOnboardingStep);

  const finish = async () => {
    await clearOnboardingStep();
    router.replace('/(tabs)');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.content}>
        <OnboardingProgress step={3} />
        <Text style={styles.title}>Where should we come?</Text>
        <Text style={styles.subtitle}>Used for doorstep wash, inspections, or free pickup & drop. You can skip and add it later.</Text>

        <PersistedAddressForm
          submitLabel="Save address & finish"
          defaults={{ label: 'Home', country: 'IN' }}
          onSaved={finish}
        />

        <SkipButton label="Skip for now" onPress={() => void finish()} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  content: { flex: 1, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16 },
  title: { fontSize: 20, fontWeight: '800', color: colors.textPrimary, letterSpacing: -0.3 },
  subtitle: { fontSize: 12, color: colors.textSecondary, marginTop: 4, marginBottom: 16, lineHeight: 17 },
});
