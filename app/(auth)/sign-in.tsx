import { useCallback, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { Button } from '@/components/Button';
import { ErrorText } from '@/components/ErrorText';
import { useAuthStore } from '@/store/auth.store';
import {
  isValidPhone,
  normalizePhone,
  PHONE_PLACEHOLDER,
  PHONE_EXAMPLE,
  SUPPORTED_COUNTRY_CODE,
  SUPPORTED_COUNTRY_NAME,
  formatPhoneDisplay,
} from '@/utils/phone';

type ScreenState = 'idle' | 'loading' | 'success' | 'error';

export default function SignIn() {
  const [phone, setPhone] = useState('');
  const [state, setState] = useState<ScreenState>('idle');
  const [error, setError] = useState<string | null>(null);
  const requestOtp = useAuthStore((s) => s.requestOtp);

  const normalized = normalizePhone(phone);
  const valid = isValidPhone(phone);
  const canSubmit = valid && state !== 'loading';

  const onSubmit = useCallback(async () => {
    if (!isValidPhone(phone)) {
      setError(`Enter a valid 10-digit mobile number. Supported: ${SUPPORTED_COUNTRY_NAME} (${SUPPORTED_COUNTRY_CODE}), e.g. ${PHONE_EXAMPLE}.`);
      setState('error');
      return;
    }
    setState('loading');
    setError(null);
    try {
      await requestOtp(normalized);
    } catch (err) {
      // Always exit the 'loading' state on failure/timeout.
      setState('error');
      setError((err as Error)?.message || 'Failed to send verification code. Please try again.');
      return;
    }
    setState('success');
    // Navigate immediately upon a successful POST /auth/request-otp response.
    router.push({ pathname: '/(auth)/verify-otp', params: { phone: normalized } });
  }, [phone, normalized, requestOtp]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <View style={styles.logo}>
              <Ionicons name="car-sport" size={24} color="#FFFFFF" />
            </View>
            <Text style={styles.title}>
              Welcome to Auto<Text style={styles.titleAccent}>Care</Text>
            </Text>
            <Text style={styles.subtitle}>
              Enter your {SUPPORTED_COUNTRY_NAME} mobile number. We&apos;ll send a one-time code to verify it.{'\n'}Supported: {SUPPORTED_COUNTRY_NAME} ({SUPPORTED_COUNTRY_CODE}).
            </Text>
          </View>

          <Text style={styles.label}>Mobile number</Text>
          <View style={[styles.inputRow, error && styles.inputRowError]}>
            <View style={styles.countryBadge}>
              <Text style={styles.countryText}>{SUPPORTED_COUNTRY_CODE}</Text>
            </View>
            <TextInput
              style={styles.input}
              placeholder={PHONE_PLACEHOLDER}
              placeholderTextColor="#9CA3AF"
              keyboardType="phone-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="send"
              value={phone}
              onChangeText={setPhone}
              onSubmitEditing={onSubmit}
              editable={state !== 'loading'}
              accessibilityLabel="Mobile phone number"
              accessibilityHint={`Enter a 10-digit ${SUPPORTED_COUNTRY_NAME} mobile number, e.g. ${PHONE_EXAMPLE}`}
            />
          </View>

          {phone.trim() !== '' && !valid ? (
            <Text style={styles.hint}>Enter a valid 10-digit {SUPPORTED_COUNTRY_NAME} mobile number, e.g. {formatPhoneDisplay(PHONE_EXAMPLE)}.</Text>
          ) : null}
          {valid ? <Text style={styles.validHint}>✓ {formatPhoneDisplay(normalized)}</Text> : null}
          {error ? <ErrorText text={error} /> : null}
          {state === 'success' ? <Text style={styles.success}>Code sent. Opening verification…</Text> : null}

          <Button
            title={state === 'loading' ? 'Sending…' : 'Send Verification Code'}
            loading={state === 'loading'}
            disabled={!canSubmit}
            onPress={onSubmit}
            style={styles.submit}
          />

          {state === 'error' ? (
            <Button title="Retry" variant="outline" onPress={onSubmit} disabled={!valid} style={styles.retry} />
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  flex: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 32, gap: 10 },
  header: { alignItems: 'center', marginBottom: 12, gap: 10 },
  logo: { width: 56, height: 56, borderRadius: 18, backgroundColor: '#FF5722', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 26, fontWeight: '800', color: '#0F172A', textAlign: 'center', letterSpacing: -0.5 },
  titleAccent: { color: '#FF5722' },
  subtitle: { fontSize: 14, color: '#64748B', textAlign: 'center', lineHeight: 20 },
  label: { fontSize: 12, fontWeight: '700', color: '#334155', marginTop: 8 },
  inputRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 16, overflow: 'hidden', backgroundColor: '#F8FAFC' },
  inputRowError: { borderColor: '#DC2626' },
  countryBadge: { paddingHorizontal: 14, paddingVertical: 14, backgroundColor: '#F1F5F9', borderRightWidth: 1, borderRightColor: '#E2E8F0' },
  countryText: { fontSize: 16, fontWeight: '700', color: '#334155' },
  input: { flex: 1, paddingHorizontal: 14, paddingVertical: 14, fontSize: 16, color: '#0F172A' },
  hint: { color: '#94A3B8', fontSize: 12 },
  validHint: { color: '#059669', fontSize: 12 },
  success: { color: '#059669', fontSize: 13, marginTop: 4 },
  submit: { marginTop: 12 },
  retry: { marginTop: 8 },
});
