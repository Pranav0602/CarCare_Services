import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAdminUsers, useAdminMutations } from '@/hooks/admin-queries';
import { colors, radius, cardShadow } from '@/theme';
import { StatusBadge } from '@/components/StatusBadge';
import { EmptyState } from '@/components/EmptyState';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';

const ROLE_FILTERS = [
  { key: undefined as string | undefined, label: 'All' },
  { key: 'CUSTOMER', label: 'Customers' },
  { key: 'GARAGE_OWNER', label: 'Partners' },
  { key: 'ADMIN', label: 'Admins' },
];

const PAGE_SIZE = 50;

export default function AdminUsers() {
  const [role, setRole] = useState<string | undefined>(undefined);
  const [status, setStatus] = useState<string | undefined>(undefined);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(0);
  const [createVisible, setCreateVisible] = useState(false);
  const [newRole, setNewRole] = useState<'GARAGE_OWNER' | 'ADMIN'>('GARAGE_OWNER');
  const [newName, setNewName] = useState('');
  const [newContact, setNewContact] = useState('');
  const [createBusy, setCreateBusy] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading, isError, refetch, isRefetching } = useAdminUsers({
    role,
    accountStatus: status,
    search: debouncedSearch || undefined,
    limit: PAGE_SIZE,
    offset: page * PAGE_SIZE,
  });
  const mutations = useAdminMutations();
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));

  const createUser = async () => {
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
          <Pressable key={f.label} onPress={() => { setRole(f.key); setPage(0); }} style={[styles.chip, role === f.key && styles.chipActive]}><Text style={[styles.chipText, role === f.key && styles.chipTextActive]}>{f.label}</Text></Pressable>
        ))}
        <Pressable onPress={() => { setStatus(status === 'SUSPENDED' ? undefined : 'SUSPENDED'); setPage(0); }} style={[styles.chip, status === 'SUSPENDED' && styles.chipActive]}><Text style={[styles.chipText, status === 'SUSPENDED' && styles.chipTextActive]}>Suspended</Text></Pressable>
      </View>
      {isLoading ? <ActivityIndicator color={colors.navy} style={{ marginTop: 40 }} /> : isError && !data ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>Couldn&apos;t load users.</Text>
          <Button title="Retry" variant="outline" onPress={() => { void refetch(); }} />
        </View>
      ) : (
        <FlatList
          data={data?.users ?? []}
          keyExtractor={(u: any) => u.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => { void refetch(); }} />}
          ListEmptyComponent={<EmptyState icon="people-outline" title="No users found" message="Try a different search or filter." />}
          ListFooterComponent={
            (data?.total ?? 0) > PAGE_SIZE ? (
              <View style={styles.paginationRow}>
                <Pressable style={[styles.pageBtn, page === 0 && styles.pageBtnDisabled]} disabled={page === 0} onPress={() => setPage((p) => Math.max(0, p - 1))} accessibilityRole="button">
                  <Text style={styles.pageBtnText}>Prev</Text>
                </Pressable>
                <Text style={styles.pageLabel}>Page {page + 1} of {totalPages}</Text>
                <Pressable style={[styles.pageBtn, page + 1 >= totalPages && styles.pageBtnDisabled]} disabled={page + 1 >= totalPages} onPress={() => setPage((p) => Math.min(totalPages - 1, p + 1))} accessibilityRole="button">
                  <Text style={styles.pageBtnText}>Next</Text>
                </Pressable>
              </View>
            ) : undefined
          }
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

      <BottomSheet visible={createVisible} onClose={() => setCreateVisible(false)}>
        <View style={styles.createSheet}>
          <Text style={styles.sheetTitle}>Provision account</Text>
          <Text style={styles.sheetSub}>
            Creating a {newRole === 'ADMIN' ? 'platform ADMIN' : 'GARAGE_OWNER partner'} account. They&apos;ll get a temporary password and must change it on first sign-in.
          </Text>
          <View style={styles.segRow}>
            {(['GARAGE_OWNER', 'ADMIN'] as const).map((r) => (
              <Pressable key={r} onPress={() => setNewRole(r)} style={[styles.segBtn, newRole === r && styles.segActive]}><Text style={[styles.segText, newRole === r && styles.segTextActive]}>{r === 'ADMIN' ? 'Admin' : 'Garage Partner'}</Text></Pressable>
            ))}
          </View>
          <TextInput style={styles.input} placeholder="Full name" placeholderTextColor={colors.textMuted} value={newName} onChangeText={setNewName} accessibilityLabel="New user name" />
          <TextInput style={styles.input} placeholder="Phone (+91…) or email" placeholderTextColor={colors.textMuted} autoCapitalize="none" value={newContact} onChangeText={setNewContact} accessibilityLabel="New user contact" />
          <Button
            title={createBusy ? 'Creating…' : 'Create account'}
            loading={createBusy}
            disabled={!newContact.trim()}
            onPress={() => { void createUser(); }}
          />
          <Button title="Cancel" variant="outline" onPress={() => setCreateVisible(false)} />
        </View>
      </BottomSheet>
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
  center: { alignItems: 'center', gap: 12, padding: 24 },
  errorText: { fontSize: 14, color: colors.textSecondary },
  paginationRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, paddingVertical: 8 },
  pageBtn: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 16, paddingVertical: 8 },
  pageBtnDisabled: { opacity: 0.4 },
  pageBtnText: { fontSize: 13, fontWeight: '700', color: colors.navy },
  pageLabel: { fontSize: 12, color: colors.textSecondary, fontWeight: '600' },
  createSheet: { padding: 16, gap: 12 },
  sheetTitle: { fontSize: 17, fontWeight: '800', color: colors.textPrimary },
  sheetSub: { fontSize: 13, color: colors.textSecondary, lineHeight: 18 },
  segRow: { flexDirection: 'row', gap: 8 },
  segBtn: { flex: 1, alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingVertical: 10 },
  segActive: { borderColor: colors.navy, backgroundColor: colors.surfaceMuted },
  segText: { fontSize: 13, fontWeight: '800', color: colors.textSecondary },
  segTextActive: { color: colors.navy },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: colors.textPrimary, backgroundColor: colors.inputBackground },
});
