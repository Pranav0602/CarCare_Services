import { useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAdminUsers, useAdminMutations } from '@/hooks/admin-queries';
import { colors, radius, cardShadow } from '@/theme';
import { StatusBadge } from '@/components/StatusBadge';
import { EmptyState } from '@/components/EmptyState';
import { ConfirmReasonModal } from '@/components/ConfirmReasonModal';

const ROLE_FILTERS = [
  { key: undefined as string | undefined, label: 'All' },
  { key: 'CUSTOMER', label: 'Customers' },
  { key: 'GARAGE_OWNER', label: 'Partners' },
  { key: 'ADMIN', label: 'Admins' },
];

export default function AdminUsers() {
  const [role, setRole] = useState<string | undefined>(undefined);
  const [status, setStatus] = useState<string | undefined>(undefined);
  const [search, setSearch] = useState('');
  const [createVisible, setCreateVisible] = useState(false);
  const [newRole, setNewRole] = useState<'GARAGE_OWNER' | 'ADMIN'>('GARAGE_OWNER');
  const [newName, setNewName] = useState('');
  const [newContact, setNewContact] = useState('');
  const [createBusy, setCreateBusy] = useState(false);
  const { data, isLoading, refetch, isRefetching } = useAdminUsers({ role, accountStatus: status, search: search || undefined });
  const mutations = useAdminMutations();

  const createUser = async (reason: string) => {
    void reason;
    if (!newContact.trim()) { Alert.alert('Contact required', 'Enter a phone or email with @ for the new account.'); return; }
    setCreateBusy(true);
    try {
      const isEmail = newContact.includes('@');
      const res: any = await mutations.createUser.mutateAsync({ role: newRole, fullName: newName.trim() || undefined, ...(isEmail ? { email: newContact.trim().toLowerCase() } : { phone: newContact.trim() }) });
      setCreateVisible(false);
      setNewName('');
      setNewContact('');
      Alert.alert('Account provisioned', res?.temporaryPassword ? `Temporary password (share securely, user must change it): ${res.temporaryPassword}` : 'Account created. The user must set a password on first sign-in.');
      void refetch();
    } catch (err) {
      Alert.alert('Could not create user', (err as Error)?.message ?? 'Please try again.');
    } finally { setCreateBusy(false); }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text style={styles.eyebrow}>PLATFORM ADMIN</Text>
          <Text style={styles.title}>Users</Text>
          <Text style={styles.sub}>{data?.total ?? 0} user(s)</Text>
        </View>
        <Pressable style={styles.addBtn} onPress={() => setCreateVisible(true)} accessibilityLabel="Provision account">
          <Ionicons name="person-add" size={18} color="#FFFFFF" /><Text style={styles.addBtnText}>Provision</Text>
        </Pressable>
      </View>
      <View style={styles.searchRow}>
        <Ionicons name="search" size={18} color={colors.textMuted} />
        <TextInput style={styles.searchInput} placeholder="Search name, phone, email…" placeholderTextColor={colors.textMuted} value={search} onChangeText={setSearch} accessibilityLabel="Search users" />
      </View>
      <View style={styles.filters}>
        {ROLE_FILTERS.map((f) => (
          <Pressable key={f.label} onPress={() => setRole(f.key)} style={[styles.chip, role === f.key && styles.chipActive]}><Text style={[styles.chipText, role === f.key && styles.chipTextActive]}>{f.label}</Text></Pressable>
        ))}
        <Pressable onPress={() => setStatus(status === 'SUSPENDED' ? undefined : 'SUSPENDED')} style={[styles.chip, status === 'SUSPENDED' && styles.chipActive]}><Text style={[styles.chipText, status === 'SUSPENDED' && styles.chipTextActive]}>Suspended</Text></Pressable>
      </View>
      {isLoading ? <ActivityIndicator color={colors.navy} style={{ marginTop: 40 }} /> : (
        <FlatList
          data={data?.users ?? []}
          keyExtractor={(u: any) => u.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => { void refetch(); }} />}
          ListEmptyComponent={<EmptyState icon="people-outline" title="No users found" message="Try a different search or filter." />}
          renderItem={({ item: u }: any) => (
            <Pressable style={styles.card} onPress={() => router.push({ pathname: '/admin/user/[id]', params: { id: u.id } })}>
              <View style={styles.cardTop}>
                <View style={styles.flex}>
                  <Text style={styles.name}>{u.fullName || 'Unnamed user'}</Text>
                  <Text style={styles.meta}>{u.phone ?? u.email ?? 'No contact'} • {u.role}</Text>
                </View>
                <StatusBadge status={u.accountStatus ?? 'ACTIVE'} />
              </View>
            </Pressable>
          )}
        />
      )}

      <ConfirmReasonModal
        visible={createVisible}
        title="Provision account"
        message={`Creating a ${newRole === 'ADMIN' ? 'platform ADMIN' : 'GARAGE_OWNER partner'} account. They'll get a temporary password and must change it on first sign-in.`}
        confirmLabel="Create account"
        requireReason={false}
        loading={createBusy}
        onCancel={() => setCreateVisible(false)}
        onConfirm={() => { void createUser(''); }}
      />
      {createVisible ? (
        <View style={styles.createCard}>
          <View style={styles.segRow}>
            {(['GARAGE_OWNER', 'ADMIN'] as const).map((r) => (
              <Pressable key={r} onPress={() => setNewRole(r)} style={[styles.segBtn, newRole === r && styles.segActive]}><Text style={[styles.segText, newRole === r && styles.segTextActive]}>{r === 'ADMIN' ? 'Admin' : 'Garage Partner'}</Text></Pressable>
            ))}
          </View>
          <TextInput style={styles.input} placeholder="Full name" placeholderTextColor={colors.textMuted} value={newName} onChangeText={setNewName} accessibilityLabel="New user name" />
          <TextInput style={styles.input} placeholder="Phone (+91…) or email" placeholderTextColor={colors.textMuted} autoCapitalize="none" value={newContact} onChangeText={setNewContact} accessibilityLabel="New user contact" />
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 12, gap: 10 },
  eyebrow: { fontSize: 11, fontWeight: '800', color: colors.navy, letterSpacing: 0.8 },
  title: { fontSize: 24, fontWeight: '800', color: colors.textPrimary },
  sub: { fontSize: 13, color: colors.textSecondary },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.navy, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 10 },
  addBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginTop: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.md, paddingHorizontal: 12 },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 14, color: colors.textPrimary },
  filters: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingVertical: 12, flexWrap: 'wrap' },
  chip: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 7 },
  chipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { fontSize: 12, fontWeight: '800', color: colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  list: { paddingHorizontal: 16, gap: 12, paddingBottom: 28 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, ...cardShadow },
  cardTop: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  name: { fontSize: 15, fontWeight: '800', color: colors.textPrimary },
  meta: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  createCard: { marginHorizontal: 16, marginBottom: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 14, gap: 10, ...cardShadow },
  segRow: { flexDirection: 'row', gap: 8 },
  segBtn: { flex: 1, alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingVertical: 10 },
  segActive: { borderColor: colors.navy, backgroundColor: colors.surfaceMuted },
  segText: { fontSize: 13, fontWeight: '800', color: colors.textSecondary },
  segTextActive: { color: colors.navy },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: colors.textPrimary, backgroundColor: colors.inputBackground },
});
