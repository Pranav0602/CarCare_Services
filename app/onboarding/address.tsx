import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { OnboardingProgress, SkipButton } from '@/components/OnboardingProgress';
import { PersistedAddressForm } from '@/components/AddressForm';
import { useAuthStore } from '@/store/auth.store';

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
        <Text style={styles.title}>Add a saved address</Text>
        <Text style={styles.subtitle}>Useful for service or pickup. You can skip and add it later.</Text>

        <PersistedAddressForm
          submitLabel="Save address & finish"
          defaults={{ label: 'Home', country: 'US' }}
          onSaved={finish}
        />

        <SkipButton label="Skip for now" onPress={() => void finish()} />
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
