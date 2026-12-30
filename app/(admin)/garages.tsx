import { useState } from 'react';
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
  const { data, isLoading, refetch, isRefetching } = useAdminGarages({ verificationStatus: filter.key === 'ALL' ? undefined : filter.key, search: search || undefined });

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
          <Pressable key={f.key} onPress={() => setFilter(f)} style={[styles.chip, filter.key === f.key && styles.chipActive]} accessibilityRole="tab" accessibilityState={{ selected: filter.key === f.key }}>
            <Text style={[styles.chipText, filter.key === f.key && styles.chipTextActive]}>{f.label}</Text>
          </Pressable>
        ))}
      </View>
      {isLoading ? <ActivityIndicator color={colors.navy} style={{ marginTop: 40 }} /> : (
        <FlatList
          data={data?.garages ?? []}
          keyExtractor={(g: any) => g.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => { void refetch(); }} />}
          ListEmptyComponent={<EmptyState icon="business-outline" title="No garages found" message="Try a different filter or search." />}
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
});
