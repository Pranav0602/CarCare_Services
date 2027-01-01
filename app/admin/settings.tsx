import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAdminSettings, useAdminMutations } from '@/hooks/admin-queries';
import { colors, radius, cardShadow } from '@/theme';
import { Button } from '@/components/Button';

export default function AdminSettings() {
  const { data, isLoading, refetch } = useAdminSettings();
  const mutations = useAdminMutations();
  const [commission, setCommission] = useState('');
  const [expiry, setExpiry] = useState('');
  const [banner, setBanner] = useState('');
  const [supportPhone, setSupportPhone] = useState('');
  const [supportEmail, setSupportEmail] = useState('');
  const [busy, setBusy] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect -- seed form fields from server settings once loaded */
  useEffect(() => {
    if (!data) return;
    setCommission(String(data.defaultCommissionRate ?? 10));
    setExpiry(String(data.requestExpiryMinutes ?? 30));
    setBanner(data.maintenanceBanner ?? '');
    setSupportPhone(data.supportPhone ?? '');
    setSupportEmail(data.supportEmail ?? '');
  }, [data]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const parseNumber = (raw: string): number | undefined => {
    const t = raw.trim();
    if (t === '') return undefined;
    const n = Number(t);
    return Number.isFinite(n) ? n : undefined;
  };

  const save = async () => {
    const commissionValue = parseNumber(commission);
    const expiryValue = parseNumber(expiry);
    if (commissionValue !== undefined && (commissionValue < 0 || commissionValue > 100)) {
      Alert.alert('Invalid commission', 'Commission rate must be between 0 and 100 (%).');
      return;
    }
    if (expiryValue !== undefined && (!Number.isInteger(expiryValue) || expiryValue < 1 || expiryValue > 10080)) {
      Alert.alert('Invalid expiry window', 'Enter whole minutes between 1 and 10080 (7 days).');
      return;
    }
    if (supportEmail.trim() && !/^\S+@\S+\.\S+$/.test(supportEmail.trim())) {
      Alert.alert('Invalid support email', 'Enter a valid email address or leave it blank.');
      return;
    }
    setBusy(true);
    try {
      await mutations.updateSettings.mutateAsync({
        defaultCommissionRate: commissionValue,
        requestExpiryMinutes: expiryValue,
        maintenanceBanner: banner,
        supportPhone: supportPhone.trim(),
        supportEmail: supportEmail.trim(),
      });
      Alert.alert('Settings saved', 'Platform settings updated.');
      void refetch();
    } catch (err) {
      Alert.alert('Could not save', (err as Error)?.message ?? 'Please try again.');
    } finally { setBusy(false); }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.headerRow}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} accessibilityLabel="Back"><Ionicons name="arrow-back" size={18} color={colors.textPrimary} /></Pressable>
        <Text style={styles.title}>Platform Settings</Text>
      </View>
      {isLoading ? <ActivityIndicator color={colors.navy} style={{ marginTop: 50 }} /> : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <Field label="Default commission rate (%)" value={commission} onChange={setCommission} keyboardType="decimal-pad" />
            <Field label="Request expiry window (minutes)" value={expiry} onChange={setExpiry} keyboardType="number-pad" />
            <Text style={styles.hint}>Pending requests older than this are auto-cancelled by the expiry worker.</Text>
            <Field label="Announcement / maintenance banner" value={banner} onChange={setBanner} placeholder="e.g. Scheduled maintenance Sunday 2–3 AM" multiline />
          </View>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Support contacts</Text>
            <Field label="Support phone" value={supportPhone} onChange={setSupportPhone} keyboardType="phone-pad" />
            <Field label="Support email" value={supportEmail} onChange={setSupportEmail} />
          </View>
          <Button title={busy ? 'Saving…' : 'Save settings'} loading={busy} onPress={() => { void save(); }} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

function Field({ label, value, onChange, keyboardType, placeholder, multiline }: { label: string; value: string; onChange: (v: string) => void; keyboardType?: 'decimal-pad' | 'number-pad' | 'phone-pad'; placeholder?: string; multiline?: boolean }) {
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <TextInput style={[styles.input, multiline && styles.inputMulti]} value={value} onChangeText={onChange} keyboardType={keyboardType} placeholder={placeholder} placeholderTextColor={colors.textMuted} multiline={multiline} accessibilityLabel={label} />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 12 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', ...cardShadow },
  title: { fontSize: 20, fontWeight: '800', color: colors.textPrimary },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, gap: 12, ...cardShadow },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.textPrimary },
  label: { fontSize: 12, fontWeight: '700', color: colors.textPrimary, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: colors.textPrimary, backgroundColor: colors.inputBackground },
  inputMulti: { minHeight: 70, textAlignVertical: 'top' },
  hint: { fontSize: 12, color: colors.textMuted },
});
