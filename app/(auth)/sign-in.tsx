import { useCallback, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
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
import { colors, radius } from '@/theme';
import {
  isValidPhone,
  normalizePhone,
  PHONE_PLACEHOLDER,
  PHONE_EXAMPLE,
  SUPPORTED_COUNTRY_CODE,
  SUPPORTED_COUNTRY_NAME,
  formatPhoneDisplay,
} from '@/utils/phone';

type Portal = 'CUSTOMER' | 'GARAGE_OWNER';
type ScreenState = 'idle' | 'loading' | 'success' | 'error';

export default function SignIn() {
  const [portal, setPortal] = useState<Portal>('CUSTOMER');
  const [garageMode, setGarageMode] = useState<'otp' | 'password'>('otp');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [state, setState] = useState<ScreenState>('idle');
  const [error, setError] = useState<string | null>(null);
  const requestOtp = useAuthStore((s) => s.requestOtp);
  const login = useAuthStore((s) => s.login);

  const normalized = normalizePhone(phone);
  const valid = isValidPhone(phone);
  const canSubmitOtp = valid && state !== 'loading';
  const canSubmitPassword = phone.trim().length > 0 && password.length >= 4 && state !== 'loading';

  const onSubmitOtp = useCallback(async () => {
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
      setState('error');
      setError((err as Error)?.message || 'Failed to send verification code. Please try again.');
      return;
    }
    setState('success');
    router.push({ pathname: '/(auth)/verify-otp', params: { phone: normalized, portal } });
  }, [phone, normalized, requestOtp, portal]);

  const onSubmitPassword = useCallback(async () => {
    setState('loading');
    setError(null);
    try {
      await login(phone.trim(), password);
      setState('success');
      router.replace('/');
    } catch (err) {
      setState('error');
      setError((err as Error)?.message || 'Sign-in failed. Check your details and try again.');
    }
  }, [phone, password, login]);

  const accent = portal === 'GARAGE_OWNER' ? colors.brandBlue : colors.brandOrange;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <View style={[styles.logo, { backgroundColor: accent }]}>
              <Ionicons name={portal === 'GARAGE_OWNER' ? 'business' : 'car-sport'} size={24} color="#FFFFFF" />
            </View>
            <Text style={styles.title}>
              Welcome to Auto<Text style={[styles.titleAccent, { color: accent }]}>Care</Text>
            </Text>
            <Text style={styles.subtitle}>
              {portal === 'GARAGE_OWNER'
                ? 'Garage partners: sign in with OTP or your phone/email + password to manage jobs, quotes and earnings.'
                : `Enter your ${SUPPORTED_COUNTRY_NAME} mobile number. We'll send a one-time code to verify it.`}
            </Text>
          </View>

          <View style={styles.segment} accessibilityRole="tablist">
            {([
              { key: 'CUSTOMER', label: 'Customer', icon: 'person' as const },
              { key: 'GARAGE_OWNER', label: 'Garage Partner', icon: 'business' as const },
            ]).map((opt) => (
              <Pressable key={opt.key} onPress={() => { setPortal(opt.key as Portal); setError(null); setState('idle'); }} style={[styles.segmentBtn, portal === opt.key && [styles.segmentBtnActive, { backgroundColor: opt.key === 'GARAGE_OWNER' ? colors.brandBlue : colors.brandOrange }]]} accessibilityRole="tab" accessibilityState={{ selected: portal === opt.key }}>
                <Ionicons name={opt.icon} size={16} color={portal === opt.key ? '#FFFFFF' : colors.textSecondary} />
                <Text style={[styles.segmentText, portal === opt.key && styles.segmentTextActive]}>{opt.label}</Text>
              </Pressable>
            ))}
          </View>

          {portal === 'GARAGE_OWNER' ? (
            <View style={styles.subSegment}>
              {(['otp', 'password'] as const).map((m) => (
                <Pressable key={m} onPress={() => setGarageMode(m)} style={[styles.subBtn, garageMode === m && styles.subBtnActive]} accessibilityRole="tab" accessibilityState={{ selected: garageMode === m }}>
                  <Text style={[styles.subText, garageMode === m && styles.subTextActive]}>{m === 'otp' ? 'Phone OTP' : 'Password'}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          {portal === 'GARAGE_OWNER' && garageMode === 'password' ? (
            <>
              <Text style={styles.label}>Phone or email</Text>
              <TextInput style={styles.inputBox} placeholder="Phone or email" placeholderTextColor="#9CA3AF" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" value={phone} onChangeText={setPhone} editable={state !== 'loading'} accessibilityLabel="Phone or email" />
              <Text style={styles.label}>Password</Text>
              <TextInput style={styles.inputBox} placeholder="Password" placeholderTextColor="#9CA3AF" secureTextEntry autoCapitalize="none" value={password} onChangeText={setPassword} editable={state !== 'loading'} accessibilityLabel="Password" />
              {error ? <ErrorText text={error} /> : null}
              <Button title={state === 'loading' ? 'Signing in…' : 'Sign In'} loading={state === 'loading'} disabled={!canSubmitPassword} onPress={onSubmitPassword} style={styles.submit} />
              <Text style={styles.partnerHint}>New garage? Use Phone OTP to register — you will set up your garage for verification next.</Text>
            </>
          ) : (
            <>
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
                  onSubmitEditing={onSubmitOtp}
                  editable={state !== 'loading'}
                  accessibilityLabel="Mobile phone number"
                />
              </View>
              {phone.trim() !== '' && !valid ? (
                <Text style={styles.hint}>Enter a valid 10-digit {SUPPORTED_COUNTRY_NAME} mobile number, e.g. {formatPhoneDisplay(PHONE_EXAMPLE)}.</Text>
              ) : null}
              {valid ? <Text style={styles.validHint}>✓ {formatPhoneDisplay(normalized)}</Text> : null}
              {error ? <ErrorText text={error} /> : null}
              {state === 'success' ? <Text style={styles.success}>Code sent. Opening verification…</Text> : null}
              <Button
                title={state === 'loading' ? 'Sending…' : portal === 'GARAGE_OWNER' ? 'Send Partner Code' : 'Send Verification Code'}
                loading={state === 'loading'}
                disabled={!canSubmitOtp}
                onPress={onSubmitOtp}
                style={styles.submit}
              />
              {state === 'error' ? (
                <Button title="Retry" variant="outline" onPress={onSubmitOtp} disabled={!valid} style={styles.retry} />
              ) : null}
              {portal === 'GARAGE_OWNER' ? <Text style={styles.partnerHint}>Register your garage with OTP — verification by our team is required before you can receive bookings.</Text> : null}
            </>
          )}

          <Pressable onPress={() => router.push('/(auth)/admin-sign-in')} style={styles.adminLink} accessibilityLabel="Admin sign in" accessibilityRole="button">
            <Ionicons name="shield-checkmark" size={17} color="#FFFFFF" />
            <View style={styles.flex}>
              <Text style={styles.adminLinkTitle}>Platform Admin</Text>
              <Text style={styles.adminLinkText}>Operator sign-in — restricted access</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color="#FFFFFF" />
          </Pressable>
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
  logo: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 26, fontWeight: '800', color: '#0F172A', textAlign: 'center', letterSpacing: -0.5 },
  titleAccent: {},
  subtitle: { fontSize: 14, color: '#64748B', textAlign: 'center', lineHeight: 20 },
  segment: { flexDirection: 'row', backgroundColor: colors.surfaceMuted, borderRadius: radius.pill, padding: 4, gap: 4 },
  segmentBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: radius.pill, paddingVertical: 10 },
  segmentBtnActive: {},
  segmentText: { fontSize: 13, fontWeight: '800', color: colors.textSecondary },
  segmentTextActive: { color: '#FFFFFF' },
  subSegment: { flexDirection: 'row', gap: 8 },
  subBtn: { flex: 1, alignItems: 'center', borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, paddingVertical: 9 },
  subBtnActive: { borderColor: colors.brandBlue, backgroundColor: colors.brandBlueSoft },
  subText: { fontSize: 13, fontWeight: '700', color: colors.textSecondary },
  subTextActive: { color: colors.brandBlue },
  label: { fontSize: 12, fontWeight: '700', color: '#334155', marginTop: 8 },
  inputRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 16, overflow: 'hidden', backgroundColor: '#F8FAFC' },
  inputRowError: { borderColor: '#DC2626' },
  inputBox: { borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 14, fontSize: 16, color: '#0F172A', backgroundColor: '#F8FAFC' },
  countryBadge: { paddingHorizontal: 14, paddingVertical: 14, backgroundColor: '#F1F5F9', borderRightWidth: 1, borderRightColor: '#E2E8F0' },
  countryText: { fontSize: 16, fontWeight: '700', color: '#334155' },
  input: { flex: 1, paddingHorizontal: 14, paddingVertical: 14, fontSize: 16, color: '#0F172A' },
  hint: { color: '#94A3B8', fontSize: 12 },
  validHint: { color: '#059669', fontSize: 12 },
  success: { color: '#059669', fontSize: 13, marginTop: 4 },
  submit: { marginTop: 12 },
  retry: { marginTop: 8 },
  partnerHint: { fontSize: 12, color: colors.textSecondary, textAlign: 'center', lineHeight: 17, marginTop: 4 },
  adminLink: {
    flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 20,
    backgroundColor: colors.navy, borderRadius: radius.lg, paddingHorizontal: 16, paddingVertical: 14,
  },
  adminLinkTitle: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  adminLinkText: { fontSize: 11, color: '#CBD5E1', fontWeight: '600', marginTop: 1 },
});
