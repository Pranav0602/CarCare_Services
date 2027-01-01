import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuthStore } from '@/store/auth.store';
import { PasswordField } from '@/components/PasswordField';
import { colors, radius, cardShadow } from '@/theme';

export default function AdminMore() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const changePassword = useAuthStore((s) => s.changePassword);
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  const links = [
    { label: 'Master Service Catalog', desc: 'Manage global service types', icon: 'pricetag-outline' as const, route: '/admin/catalog-editor' as const },
    { label: 'Review Moderation', desc: 'Hide abusive or flagged reviews', icon: 'star-outline' as const, route: '/admin/reviews' as const },
    { label: 'Audit Logs', desc: 'Immutable platform activity trail', icon: 'list-outline' as const, route: '/admin/audit-logs' as const },
    { label: 'Platform Settings', desc: 'Commission, expiry, banner, support', icon: 'settings-outline' as const, route: '/admin/settings' as const },
  ];

  const submitPw = async () => {
    if (!currentPw || newPw.length < 8) { Alert.alert('Check password', 'Enter current password and a new password of at least 8 characters.'); return; }
    if (newPw !== confirmPw) { Alert.alert('Passwords do not match', 'Confirm the new password exactly.'); return; }
    setPwBusy(true);
    try {
      await changePassword(currentPw, newPw);
      setCurrentPw(''); setNewPw(''); setConfirmPw('');
      Alert.alert('Password updated', 'Other admin sessions were revoked.');
    } catch (err) {
      Alert.alert('Could not update', (err as Error)?.message ?? 'Please try again.');
    } finally { setPwBusy(false); }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.eyebrow}>PLATFORM ADMIN</Text>
        <Text style={styles.title}>More</Text>
        <View style={styles.profileCard}>
          <View style={styles.avatar}><Ionicons name="shield-checkmark" size={22} color="#FFFFFF" /></View>
          <View>
            <Text style={styles.profileName}>{user?.fullName || 'Platform Admin'}</Text>
            <Text style={styles.muted}>{user?.email ?? user?.phone ?? ''} • ADMIN</Text>
          </View>
        </View>

        {links.map((l) => (
          <Pressable key={l.route} style={styles.linkCard} onPress={() => router.push(l.route as never)}>
            <View style={styles.linkIcon}><Ionicons name={l.icon} size={20} color={colors.navy} /></View>
            <View style={styles.flex}>
              <Text style={styles.linkLabel}>{l.label}</Text>
              <Text style={styles.muted}>{l.desc}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>
        ))}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Change password</Text>
          <PasswordField placeholder="Current password" value={currentPw} onChangeText={setCurrentPw} accessibilityLabel="Current password" />
          <PasswordField placeholder="New password (8+ chars)" value={newPw} onChangeText={setNewPw} accessibilityLabel="New password" />
          <PasswordField placeholder="Confirm new password" value={confirmPw} onChangeText={setConfirmPw} accessibilityLabel="Confirm new password" />
          <Pressable
            style={[styles.pwBtn, (pwBusy || !currentPw || !newPw || !confirmPw) && styles.pwBtnDisabled]}
            disabled={pwBusy || !currentPw || !newPw || !confirmPw}
            onPress={() => { void submitPw(); }}
            accessibilityRole="button"
          >
            <Text style={styles.pwBtnText}>{pwBusy ? 'Updating…' : 'Update password'}</Text>
          </Pressable>
        </View>

        <Pressable style={styles.signOut} onPress={() => { void logout(); }} accessibilityRole="button"><Text style={styles.signOutText}>Sign out</Text></Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  eyebrow: { fontSize: 11, fontWeight: '800', color: colors.navy, letterSpacing: 0.8 },
  title: { fontSize: 24, fontWeight: '800', color: colors.textPrimary },
  profileCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, ...cardShadow },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
  profileName: { fontSize: 16, fontWeight: '800', color: colors.textPrimary },
  muted: { fontSize: 13, color: colors.textSecondary },
  linkCard: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, ...cardShadow },
  linkIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  linkLabel: { fontSize: 15, fontWeight: '800', color: colors.textPrimary },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, gap: 10, ...cardShadow },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.textPrimary },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: colors.textPrimary, backgroundColor: colors.inputBackground },
  pwBtn: { backgroundColor: colors.navy, borderRadius: radius.md, paddingVertical: 13, alignItems: 'center' },
  pwBtnDisabled: { opacity: 0.5 },
  pwBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  signOut: { alignItems: 'center', paddingVertical: 12 },
  signOutText: { color: colors.danger, fontSize: 15, fontWeight: '800' },
});
