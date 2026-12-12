import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { ErrorText } from '@/components/ErrorText';
import { OnboardingProgress } from '@/components/OnboardingProgress';
import { useAuthStore } from '@/store/auth.store';

export default function OnboardingName() {
  const profile = useAuthStore((s) => s.profile);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const setOnboardingStep = useAuthStore((s) => s.setOnboardingStep);
  const [name, setName] = useState(profile?.fullName ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const valid = name.trim().length >= 1;

  const onContinue = async () => {
    if (!valid) {
      setError('Please enter your name');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await updateProfile({ fullName: name.trim() });
      await setOnboardingStep('vehicle');
      router.push('/onboarding/vehicle');
    } catch (err) {
      setError((err as Error)?.message || 'Could not save your name. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <OnboardingProgress step={1} />
          <Text style={styles.title}>What&apos;s your name?</Text>
          <Text style={styles.subtitle}>We&apos;ll use this for your account and bookings.</Text>

          <TextInput
            style={styles.input}
            placeholder="Full name"
            placeholderTextColor="#9CA3AF"
            value={name}
            onChangeText={setName}
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
            returnKeyType="done"
            onSubmitEditing={onContinue}
            editable={!saving}
            accessibilityLabel="Full name"
            maxLength={255}
          />
          {error ? <ErrorText text={error} /> : null}

          <Button title={saving ? 'Saving…' : 'Continue'} loading={saving} disabled={!valid || saving} onPress={onContinue} style={styles.button} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  flex: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 24, paddingVertical: 32 },
  title: { fontSize: 24, fontWeight: '700', color: '#111827', marginBottom: 8 },
  subtitle: { fontSize: 14, color: '#6B7280', marginBottom: 24 },
  input: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 14, fontSize: 16, color: '#111827' },
  button: { marginTop: 16 },
});
