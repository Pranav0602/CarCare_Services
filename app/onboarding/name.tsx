import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { Button } from '@/components/Button';
import { ErrorText } from '@/components/ErrorText';
import { OnboardingProgress } from '@/components/OnboardingProgress';
import { useAuthStore } from '@/store/auth.store';
import { colors, radius } from '@/theme';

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
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <OnboardingProgress step={1} />
          <Text style={styles.title}>Tell us about you</Text>
          <Text style={styles.subtitle}>We&apos;ll use this for your account and bookings.</Text>

          <View>
            <Text style={styles.label}>Full Name *</Text>
            <TextInput
              style={styles.input}
              placeholder="Your Full Name"
              placeholderTextColor={colors.textMuted}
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
          </View>
          {error ? <ErrorText text={error} /> : null}

          <Button title={saving ? 'Saving…' : 'Continue'} loading={saving} disabled={!valid || saving} onPress={onContinue} style={styles.button} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  flex: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 32 },
  title: { fontSize: 20, fontWeight: '800', color: colors.textPrimary, letterSpacing: -0.3 },
  subtitle: { fontSize: 12, color: colors.textSecondary, marginTop: 4, marginBottom: 20 },
  label: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 13,
    fontWeight: '500',
    color: colors.textPrimary,
    backgroundColor: colors.inputBackground,
  },
  button: { marginTop: 20 },
});
