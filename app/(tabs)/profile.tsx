import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useAuthStore } from '@/store/auth.store';
import { formatPhoneDisplay } from '@/utils/phone';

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

  // Load the customer profile from the server (verified phone, name, etc.).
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
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.header}><Text style={styles.title}>Profile</Text></View>

          {profileLoading ? <ActivityIndicator color="#2563EB" style={styles.loader} /> : null}

          <View style={styles.card}>
            {editing ? (
              <>
                <TextInput
                  style={styles.input}
                  value={name}
                  onChangeText={setName}
                  placeholder="Full name"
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
                  <Text style={styles.name}>{profile?.fullName || user?.fullName || 'You'}</Text>
                  <TouchableOpacity onPress={() => { setName(profile?.fullName ?? user?.fullName ?? ''); setEditing(true); }} accessibilityLabel="Edit name">
                    <Text style={styles.editLink}>Edit</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.phone}>{phone ? formatPhoneDisplay(phone) : 'Not set'} {verified ? '· verified' : ''}</Text>
                <Text style={styles.role}>Role: {profile?.role ?? user?.role ?? 'CUSTOMER'}</Text>
                {profile?.email ? <Text style={styles.role}>{profile.email}</Text> : null}
                {error ? <Text style={styles.error}>{error}</Text> : null}
              </>
            )}
          </View>

          <TouchableOpacity style={styles.row} onPress={() => router.push('/(tabs)/bookings')} accessibilityLabel="Bookings"><Text style={styles.rowLabel}>Bookings</Text></TouchableOpacity>
          <TouchableOpacity style={styles.row} onPress={() => router.push('/(tabs)/vehicles')} accessibilityLabel="My vehicles"><Text style={styles.rowLabel}>My Vehicles</Text></TouchableOpacity>
          <TouchableOpacity style={styles.row} onPress={() => router.push('/addresses')} accessibilityLabel="Saved addresses">
            <Text style={styles.rowLabel}>Saved Addresses{profile?.addresses ? ` (${profile.addresses.length})` : ''}</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.row} onPress={() => void refresh()} accessibilityLabel="Refresh profile"><Text style={styles.rowLabel}>Refresh</Text></TouchableOpacity>

          <TouchableOpacity style={styles.logout} onPress={() => Alert.alert('Sign out', 'Are you sure?', [{ text: 'Cancel' }, { text: 'Sign out', style: 'destructive', onPress: () => void logout() }])}>
            <Text style={styles.logoutLabel}>Sign Out</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  flex: { flex: 1 },
  container: { flexGrow: 1, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24 },
  header: { marginBottom: 8 },
  title: { fontSize: 22, fontWeight: '700', color: '#111827' },
  loader: { marginVertical: 8 },
  card: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 14, padding: 16, gap: 4, marginBottom: 10 },
  nameRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { fontSize: 18, fontWeight: '700', color: '#111827', flex: 1 },
  phone: { fontSize: 13, color: '#6B7280' },
  role: { fontSize: 12, color: '#9CA3AF' },
  editLink: { color: '#2563EB', fontSize: 14, fontWeight: '600' },
  input: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, fontSize: 16, color: '#111827' },
  editRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  editBtn: { backgroundColor: '#2563EB', borderRadius: 10, paddingHorizontal: 16, paddingVertical: 10 },
  editBtnText: { color: '#FFFFFF', fontWeight: '600' },
  editBtnGhost: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, paddingHorizontal: 16, paddingVertical: 10 },
  editBtnGhostText: { color: '#374151' },
  error: { color: '#DC2626', fontSize: 13, marginTop: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  rowLabel: { color: '#374151', fontSize: 15 },
  logout: { marginTop: 20, backgroundColor: '#DC2626', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  logoutLabel: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
});
