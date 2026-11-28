import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useState } from 'react';
import { useAuthStore } from '@/store/auth.store';
import { OTPInput } from '@/components/OTPInput';
import { Button } from '@/components/Button';
import { ErrorText } from '@/components/ErrorText';

export default function VerifyOtp() {
  const params = useLocalSearchParams();
  const phone = (params.phone as string) ?? '';
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const verifyOtp = useAuthStore((s) => s.verifyOtp);

  const onVerify = async () => {
    const trimmedPhone = phone.trim();
    const trimmedCode = code.trim();
    if (!trimmedPhone || trimmedCode.length !== 6) {
      setError('Enter the 6-digit code');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await verifyOtp(trimmedPhone, trimmedCode);
    } catch (err) {
      setError((err as Error).message ?? 'Invalid code');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Verify your code</Text>
      <Text style={styles.subtitle}>Enter the code we sent to {phone || 'your phone'}</Text>

      <OTPInput value={code} onChange={setCode} length={6} disabled={loading} />
      {error ? <ErrorText text={error} /> : null}

      <Button title={loading ? 'Verifying…' : 'Verify Code'} loading={loading} onPress={onVerify} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', paddingHorizontal: 24, gap: 16 },
  title: { fontSize: 26, fontWeight: '700', color: '#111827' },
  subtitle: { fontSize: 14, color: '#6B7280', marginBottom: 24 },
});
