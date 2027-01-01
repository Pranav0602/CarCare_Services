import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAdminGarages } from '@/hooks/admin-queries';
import { colors, radius, cardShadow } from '@/theme';
import { StatusBadge } from '@/components/StatusBadge';
import { EmptyState } from '@/components/EmptyState';

const FILTERS = [
  { key: 'PENDING', label: 'Pending' },
  { key: 'APPROVED', label: 'Approved' },
  { key: 'REJECTED', label: 'Rejected' },
  { key: 'SUSPENDED', label: 'Suspended' },
  { key: 'ALL', label: 'All' },
] as const;

export default function AdminGarages() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>(FILTERS[0]);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const PAGE_SIZE = 50;
  const { data, isLoading, isError, refetch, isRefetching } = useAdminGarages({
    verificationStatus: filter.key === 'ALL' ? undefined : filter.key,
    search: debouncedSearch || undefined,
    limit: PAGE_SIZE,
    offset: page * PAGE_SIZE,
  });
  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>PLATFORM ADMIN</Text>
        <Text style={styles.title}>Garages</Text>
        <Text style={styles.sub}>{data?.total ?? 0} garage(s)</Text>
      </View>
      <View style={styles.searchRow}>
        <Ionicons name="search" size={18} color={colors.textMuted} />
        <TextInput style={styles.searchInput} placeholder="Search name, phone, owner…" placeholderTextColor={colors.textMuted} value={search} onChangeText={setSearch} accessibilityLabel="Search garages" />
      </View>
      <View style={styles.filters}>
        {FILTERS.map((f) => (
          <Pressable key={f.key} onPress={() => { setFilter(f); setPage(0); }} style={[styles.chip, filter.key === f.key && styles.chipActive]} accessibilityRole="tab" accessibilityState={{ selected: filter.key === f.key }}>
            <Text style={[styles.chipText, filter.key === f.key && styles.chipTextActive]}>{f.label}</Text>
          </Pressable>
        ))}
      </View>
      {isLoading ? <ActivityIndicator color={colors.navy} style={{ marginTop: 40 }} /> : isError && !data ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>Couldn&apos;t load garages.</Text>
          <Pressable style={styles.retryBtn} onPress={() => { void refetch(); }} accessibilityRole="button"><Text style={styles.retryBtnText}>Retry</Text></Pressable>
        </View>
      ) : (
        <FlatList
          data={data?.garages ?? []}
          keyExtractor={(g: any) => g.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => { void refetch(); }} />}
          ListEmptyComponent={<EmptyState icon="business-outline" title="No garages found" message="Try a different filter or search." />}
          ListFooterComponent={
            (data?.total ?? 0) > PAGE_SIZE ? (
              <View style={styles.paginationRow}>
                <Pressable style={[styles.pageBtn, page === 0 && styles.pageBtnDisabled]} disabled={page === 0} onPress={() => setPage((p) => Math.max(0, p - 1))} accessibilityRole="button"><Text style={styles.pageBtnText}>Prev</Text></Pressable>
                <Text style={styles.pageLabel}>Page {page + 1} of {totalPages}</Text>
                <Pressable style={[styles.pageBtn, page + 1 >= totalPages && styles.pageBtnDisabled]} disabled={page + 1 >= totalPages} onPress={() => setPage((p) => Math.min(totalPages - 1, p + 1))} accessibilityRole="button"><Text style={styles.pageBtnText}>Next</Text></Pressable>
              </View>
            ) : undefined
          }
          renderItem={({ item: g }: any) => (
            <Pressable style={styles.card} onPress={() => router.push({ pathname: '/admin/garage/[id]', params: { id: g.id } })}>
              <View style={styles.cardTop}>
                <View style={styles.flex}>
                  <Text style={styles.name}>{g.name}</Text>
                  <Text style={styles.meta}>{g.city ?? g.address ?? 'Location n/a'} • {g.phone ?? 'No phone'}</Text>
                  <Text style={styles.meta}>{g.ratingAvg ? `${Number(g.ratingAvg).toFixed(1)} ★ (${g.totalReviews ?? 0})` : 'No reviews'} • Commission {g.commissionRate ?? 10}%</Text>
                </View>
                <StatusBadge status={g.verificationStatus ?? (g.isVerified ? 'APPROVED' : 'PENDING')} />
              </View>
              <Text style={styles.meta}>{g.fulfillmentType === 'MOBILE_SERVICE' ? 'Mobile service' : 'Garage drop-off'} • {g.isAcceptingOrders === false ? 'Not accepting orders' : 'Accepting orders'}</Text>
            </Pressable>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  header: { paddingHorizontal: 16, paddingTop: 12, gap: 2 },
  eyebrow: { fontSize: 11, fontWeight: '800', color: colors.navy, letterSpacing: 0.8 },
  title: { fontSize: 24, fontWeight: '800', color: colors.textPrimary },
  sub: { fontSize: 13, color: colors.textSecondary },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginTop: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.md, paddingHorizontal: 12 },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 14, color: colors.textPrimary },
  filters: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingVertical: 12, flexWrap: 'wrap' },
  chip: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 8 },
  chipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { fontSize: 13, fontWeight: '700', color: colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  list: { paddingHorizontal: 16, gap: 12, paddingBottom: 28 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, gap: 6, ...cardShadow },
  cardTop: { flexDirection: 'row', gap: 10 },
  name: { fontSize: 15, fontWeight: '800', color: colors.textPrimary },
  meta: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  center: { alignItems: 'center', gap: 12, padding: 24 },
  errorText: { fontSize: 14, color: colors.textSecondary },
  retryBtn: { borderWidth: 1, borderColor: colors.navy, borderRadius: radius.pill, paddingHorizontal: 18, paddingVertical: 9 },
  retryBtnText: { color: colors.navy, fontWeight: '800', fontSize: 13 },
  paginationRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, paddingVertical: 8 },
  pageBtn: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 16, paddingVertical: 8 },
  pageBtnDisabled: { opacity: 0.4 },
  pageBtnText: { fontSize: 13, fontWeight: '700', color: colors.navy },
  pageLabel: { fontSize: 12, color: colors.textSecondary, fontWeight: '600' },
});
