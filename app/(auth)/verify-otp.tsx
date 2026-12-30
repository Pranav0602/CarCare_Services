import { useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { Button } from '@/components/Button';
import { ErrorText } from '@/components/ErrorText';
import { OTPInput } from '@/components/OTPInput';
import { useAuthStore } from '@/store/auth.store';
import { formatPhoneDisplay } from '@/utils/phone';

const CODE_LENGTH = 6;
const RESEND_SECONDS = 30;
type ScreenState = 'idle' | 'loading' | 'success' | 'error';

export default function VerifyOtp() {
  const params = useLocalSearchParams();
  const phone = (params.phone as string) ?? '';
  const portal = ((params.portal as string) === 'GARAGE_OWNER' ? 'GARAGE_OWNER' : 'CUSTOMER') as 'CUSTOMER' | 'GARAGE_OWNER';
  const requestOtp = useAuthStore((s) => s.requestOtp);
  const verifyOtp = useAuthStore((s) => s.verifyOtp);

  const [code, setCode] = useState('');
  const [state, setState] = useState<ScreenState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(RESEND_SECONDS);
  const [resending, setResending] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const startTimer = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    setResendIn(RESEND_SECONDS);
    timer.current = setInterval(() => setResendIn((s) => (s > 0 ? s - 1 : 0)), 1000);
  }, []);

  // Start countdown on mount / phone change. (Timer callback setState is allowed.)
  useEffect(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = setInterval(() => setResendIn((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, [phone]);

  const canVerify = code.trim().length === CODE_LENGTH && state !== 'loading';

  const onVerify = useCallback(async () => {
    const trimmedCode = code.trim();
    if (!phone.trim() || trimmedCode.length !== CODE_LENGTH) {
      setError(`Enter the ${CODE_LENGTH}-digit code`);
      setState('error');
      return;
    }
    setState('loading');
    setError(null);
    try {
      await verifyOtp(phone.trim(), trimmedCode, portal);
      setState('success');
      // Root routing decides onboarding vs home; go to root resolver.
      router.replace('/');
    } catch (err) {
      setState('error');
      setError((err as Error)?.message || 'Invalid code. You can retry while it is still valid, or resend.');
      // A wrong OTP does NOT consume the code; keep it enterable for retry.
    }
  }, [code, phone, verifyOtp, portal]);

  const onResend = useCallback(async () => {
    if (resending || resendIn > 0) return;
    setResending(true);
    setError(null);
    try {
      await requestOtp(phone.trim());
      setCode('');
      startTimer();
    } catch (err) {
      setError((err as Error)?.message || 'Could not resend code. Please try again.');
      setState('error');
    } finally {
      setResending(false);
    }
  }, [phone, requestOtp, resending, resendIn, startTimer]);

  const onEditPhone = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    router.back();
  }, []);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Pressable onPress={onEditPhone} style={styles.back} accessibilityLabel="Edit phone number">
            <Ionicons name="chevron-back" size={20} color="#FF5722" />
            <Text style={styles.backText}>Edit number</Text>
          </Pressable>

          <Text style={styles.title}>Verify your code</Text>
          <Text style={styles.subtitle}>Enter the {CODE_LENGTH}-digit code we sent to {formatPhoneDisplay(phone) || 'your phone'}.</Text>

          <OTPInput value={code} onChange={setCode} length={CODE_LENGTH} disabled={state === 'loading' || state === 'success'} />

          {error ? <ErrorText text={error} /> : null}
          {state === 'success' ? <Text style={styles.success}>Verified! Setting up your account…</Text> : null}

          <Button
            title={state === 'loading' ? 'Verifying…' : 'Verify Code'}
            loading={state === 'loading'}
            disabled={!canVerify}
            onPress={onVerify}
          />

          <View style={styles.resendRow}>
            <Pressable onPress={onResend} disabled={resendIn > 0 || resending} accessibilityLabel="Resend verification code" accessibilityState={{ disabled: resendIn > 0 || resending }}>
              <Text style={[styles.resend, (resendIn > 0 || resending) && styles.resendDisabled]}>
                {resending ? 'Resending…' : resendIn > 0 ? `Resend code in ${resendIn}s` : 'Resend code'}
              </Text>
            </Pressable>
          </View>

          {state === 'error' ? (
            <Button title="Retry" variant="outline" onPress={onVerify} disabled={!canVerify} style={styles.retry} />
          ) : null}

          <Pressable onPress={onEditPhone} accessibilityLabel="Use a different phone number" style={styles.editNumber}>
            <Text style={styles.editNumberText}>Wrong number? Edit phone</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  flex: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 32, gap: 16 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginBottom: 8 },
  backText: { color: '#E64A19', fontSize: 14, fontWeight: '600' },
  title: { fontSize: 26, fontWeight: '800', color: '#0F172A' },
  subtitle: { fontSize: 14, color: '#64748B', marginBottom: 8, lineHeight: 20 },
  success: { color: '#059669', fontSize: 13 },
  resendRow: { alignItems: 'center', marginTop: 4 },
  resend: { color: '#E64A19', fontSize: 14, fontWeight: '700' },
  resendDisabled: { color: '#9CA3AF' },
  retry: { marginTop: 4 },
  editNumber: { alignItems: 'center', marginTop: 8, paddingVertical: 8 },
  editNumberText: { color: '#6B7280', fontSize: 13 },
});
