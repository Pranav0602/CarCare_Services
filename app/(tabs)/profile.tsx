import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useAuthStore } from '@/store/auth.store';
import { formatPhoneDisplay } from '@/utils/phone';
import { colors, radius } from '@/theme';

export default function Profile() {
  const profile = useAuthStore((s) => s.profile);
  const user = useAuthStore((s) => s.user);
  const profileLoading = useAuthStore((s) => s.profileLoading);
  const loadProfile = useAuthStore((s) => s.loadProfile);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const logout = useAuthStore((s) => s.logout);

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(profile?.fullName ?? user?.fullName ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    setError(null);
    try {
      await loadProfile();
    } catch (err) {
      setError((err as Error)?.message || 'Could not load profile');
    }
  };

  const phone = profile?.phone ?? user?.phone;
  const verified = profile?.isVerified ?? true;
  const displayName = profile?.fullName || user?.fullName || 'AutoCare User';
  const defaultAddress = profile?.addresses?.find((a) => a.isDefault) ?? profile?.addresses?.[0];

  const save = async () => {
    if (!name.trim()) {
      setError('Name cannot be empty');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await updateProfile({ fullName: name.trim() });
      setEditing(false);
      await refresh();
    } catch (err) {
      setError((err as Error)?.message || 'Could not save profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {profileLoading ? <ActivityIndicator color={colors.brandOrange} style={styles.loader} /> : null}

          <View style={styles.heroCard}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{displayName.charAt(0).toUpperCase()}</Text>
            </View>
            <View style={styles.flex}>
              {editing ? (
                <>
                  <TextInput
                    style={styles.input}
                    value={name}
                    onChangeText={setName}
                    placeholder="Full name"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="words"
                    accessibilityLabel="Full name"
                    maxLength={255}
                  />
                  {error ? <Text style={styles.error}>{error}</Text> : null}
                  <View style={styles.editRow}>
                    <TouchableOpacity style={styles.editBtn} onPress={save} disabled={saving} accessibilityLabel="Save name">
                      <Text style={styles.editBtnText}>{saving ? 'Saving…' : 'Save'}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.editBtnGhost} onPress={() => setEditing(false)} disabled={saving} accessibilityLabel="Cancel editing">
                      <Text style={styles.editBtnGhostText}>Cancel</Text>
                    </TouchableOpacity>
                  </View>
                </>
              ) : (
                <>
                  <View style={styles.nameRow}>
                    <Text style={styles.name} numberOfLines={1}>
                      {displayName}
                    </Text>
                    <TouchableOpacity
                      onPress={() => {
                        setName(profile?.fullName ?? user?.fullName ?? '');
                        setEditing(true);
                      }}
                      accessibilityLabel="Edit name"
                    >
                      <Text style={styles.editLink}>Edit</Text>
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.phone}>
                    {phone ? formatPhoneDisplay(phone) : 'Not set'} {verified ? '· verified' : ''}
                  </Text>
                  {profile?.email ? <Text style={styles.role}>{profile.email}</Text> : null}
                  {error ? <Text style={styles.errorLight}>{error}</Text> : null}
                </>
              )}
            </View>
          </View>

          <TouchableOpacity style={styles.addressCard} onPress={() => router.push('/addresses')} activeOpacity={0.9}>
            <View style={styles.addressHeader}>
              <Ionicons name="location-outline" size={16} color={colors.brandOrange} />
              <Text style={styles.addressTitle}>Saved Address{defaultAddress?.label ? ` (${defaultAddress.label})` : ''}</Text>
            </View>
            <Text style={styles.addressBody}>
              {defaultAddress
                ? `${defaultAddress.addressLine1}${defaultAddress.addressLine2 ? `, ${defaultAddress.addressLine2}` : ''}, ${defaultAddress.city}${defaultAddress.postalCode ? ` - ${defaultAddress.postalCode}` : ''}`
                : 'No saved address yet. Tap to add one.'}
            </Text>
          </TouchableOpacity>

          <View style={styles.menuCard}>
            <MenuRow icon="calendar-outline" label="Bookings" onPress={() => router.push('/(tabs)/bookings')} />
            <MenuRow icon="car-outline" label="My Vehicles" onPress={() => router.push('/(tabs)/vehicles')} />
            <MenuRow
              icon="location-outline"
              label={`Saved Addresses${profile?.addresses ? ` (${profile.addresses.length})` : ''}`}
              onPress={() => router.push('/addresses')}
            />
            <MenuRow icon="headset-outline" label="Help & Support" onPress={() => void refresh()} />
            <MenuRow icon="refresh-outline" label="Refresh Profile" onPress={() => void refresh()} last />
          </View>

          <TouchableOpacity
            style={styles.logout}
            onPress={() => Alert.alert('Sign out', 'Are you sure?', [{ text: 'Cancel' }, { text: 'Sign out', style: 'destructive', onPress: () => void logout() }])}
          >
            <Ionicons name="log-out-outline" size={16} color={colors.danger} />
            <Text style={styles.logoutLabel}>Sign Out</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function MenuRow({ icon, label, onPress, last }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void; last?: boolean }) {
  return (
    <TouchableOpacity style={[styles.menuRow, !last && styles.menuRowBorder]} onPress={onPress} activeOpacity={0.85} accessibilityRole="button">
      <View style={styles.menuLabelRow}>
        <Ionicons name={icon} size={16} color={colors.textMuted} />
        <Text style={styles.menuLabel}>{label}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.border} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  container: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 24, gap: 16 },
  loader: { marginVertical: 4 },
  heroCard: { backgroundColor: colors.navy, borderRadius: 24, padding: 20, flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 56, height: 56, borderRadius: 16, backgroundColor: colors.brandOrange, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF', fontSize: 20, fontWeight: '800' },
  nameRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { fontSize: 16, fontWeight: '800', color: '#FFFFFF', flex: 1 },
  phone: { fontSize: 12, color: '#CBD5E1', marginTop: 2 },
  role: { fontSize: 12, color: '#94A3B8', marginTop: 1 },
  editLink: { color: '#FB923C', fontSize: 13, fontWeight: '700' },
  input: { backgroundColor: '#FFFFFF', borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, color: colors.textPrimary },
  editRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  editBtn: { backgroundColor: colors.brandOrange, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 9 },
  editBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  editBtnGhost: { borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 9 },
  editBtnGhostText: { color: '#FFFFFF' },
  error: { color: '#FECACA', fontSize: 12, marginTop: 4 },
  errorLight: { color: '#FECACA', fontSize: 12, marginTop: 4 },
  addressCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, gap: 6 },
  addressHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  addressTitle: { fontSize: 12, fontWeight: '800', color: colors.textPrimary },
  addressBody: { fontSize: 12, color: colors.textSecondary, lineHeight: 17 },
  menuCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, overflow: 'hidden' },
  menuRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 },
  menuRowBorder: { borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  menuLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  menuLabel: { fontSize: 13, fontWeight: '600', color: '#334155' },
  logout: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.lg,
    paddingVertical: 14,
  },
  logoutLabel: { color: colors.danger, fontSize: 14, fontWeight: '800' },
});
