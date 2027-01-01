import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '@/components/Button';
import { ErrorText } from '@/components/ErrorText';
import { PasswordField } from '@/components/PasswordField';
import { useAuthStore } from '@/store/auth.store';
import { colors, radius } from '@/theme';

export default function AdminSignIn() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const adminLogin = useAuthStore((s) => s.adminLogin);

  const submit = async () => {
    if (!identifier.trim() || !password) { setError('Enter your admin email/phone and password.'); return; }
    setLoading(true);
    setError(null);
    try {
      await adminLogin(identifier.trim(), password);
      router.replace('/');
    } catch (err) {
      setError((err as Error)?.message || 'Admin sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.back()} style={styles.back}><Ionicons name="chevron-back" size={20} color={colors.navy} /><Text style={styles.backText}>Back</Text></Pressable>
        <View style={styles.header}>
          <View style={styles.logo}><Ionicons name="shield-checkmark" size={26} color="#FFFFFF" /></View>
          <Text style={styles.title}>Platform Admin</Text>
          <Text style={styles.subtitle}>Restricted access for CarCare operators. Admin accounts are provisioned by an existing administrator — there is no public signup.</Text>
        </View>
        <Text style={styles.label}>Email or phone</Text>
        <TextInput
          style={styles.input}
          placeholder="admin@carcare.in"
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType={identifier.includes('@') ? 'email-address' : 'phone-pad'}
          value={identifier}
          onChangeText={setIdentifier}
          accessibilityLabel="Admin identifier"
        />
        <PasswordField
          label="Password"
          placeholder="Password"
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={submit}
          returnKeyType="go"
          accessibilityLabel="Admin password"
        />
        {error ? <ErrorText text={error} /> : null}
        <Button title={loading ? 'Signing in…' : 'Sign In as Admin'} loading={loading} disabled={!identifier.trim() || !password} onPress={submit} variant="dark" style={styles.submit} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 32, gap: 10 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 8 },
  backText: { color: colors.navy, fontSize: 14, fontWeight: '700' },
  header: { alignItems: 'center', marginBottom: 12, gap: 10 },
  logo: { width: 56, height: 56, borderRadius: 18, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 24, fontWeight: '800', color: colors.textPrimary, textAlign: 'center' },
  subtitle: { fontSize: 14, color: colors.textSecondary, textAlign: 'center', lineHeight: 20 },
  label: { fontSize: 12, fontWeight: '700', color: colors.textPrimary, marginTop: 8 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 14, fontSize: 16, color: colors.textPrimary, backgroundColor: colors.inputBackground },
  submit: { marginTop: 12 },
});
