import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '@/components/Button';
import { ErrorText } from '@/components/ErrorText';
import { PasswordField } from '@/components/PasswordField';
import { useAuthStore } from '@/store/auth.store';
import { colors } from '@/theme';

export default function ChangePassword() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changePassword = useAuthStore((s) => s.changePassword);
  const setPassword = useAuthStore((s) => s.setPassword);
  const mustChange = useAuthStore((s) => s.mustChangePassword);

  const submit = async () => {
    if (next.length < 8) { setError('New password must be at least 8 characters.'); return; }
    if (next !== confirm) { setError('Passwords do not match.'); return; }
    setLoading(true);
    setError(null);
    try {
      if (mustChange && !current) {
        await setPassword(next);
      } else {
        await changePassword(current, next);
      }
      router.replace('/');
    } catch (err) {
      setError((err as Error)?.message || 'Could not update password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.iconWrap}><Ionicons name="key-outline" size={28} color={colors.navy} /></View>
        <Text style={styles.title}>Set a new password</Text>
        <Text style={styles.subtitle}>{mustChange ? 'Your account was provisioned with a temporary password. Please set your own password to continue.' : 'Verify your current password, then choose a new one. Other sessions will be signed out.'}</Text>
        {mustChange ? (
          <PasswordField
            label="Temporary password (optional — leave blank to just set a new one)"
            placeholder="Temporary password"
            value={current}
            onChangeText={setCurrent}
            accessibilityLabel="Temporary password"
          />
        ) : (
          <PasswordField
            label="Current password"
            placeholder="Current password"
            value={current}
            onChangeText={setCurrent}
            accessibilityLabel="Current password"
          />
        )}
        <PasswordField label="New password" placeholder="At least 8 characters" value={next} onChangeText={setNext} accessibilityLabel="New password" />
        <PasswordField label="Confirm new password" placeholder="Repeat new password" value={confirm} onChangeText={setConfirm} onSubmitEditing={submit} returnKeyType="go" accessibilityLabel="Confirm new password" />
        {error ? <ErrorText text={error} /> : null}
        <Button title={loading ? 'Updating…' : 'Update Password'} loading={loading} disabled={!next || !confirm || (!mustChange && !current)} onPress={submit} style={styles.submit} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 32, gap: 10 },
  iconWrap: { alignSelf: 'center', width: 56, height: 56, borderRadius: 18, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 24, fontWeight: '800', color: colors.textPrimary, textAlign: 'center' },
  subtitle: { fontSize: 14, color: colors.textSecondary, textAlign: 'center', lineHeight: 20, marginBottom: 8 },
  submit: { marginTop: 12 },
});
