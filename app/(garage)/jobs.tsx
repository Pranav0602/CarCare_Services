import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMyGarages, useGarageJobs, useGarageMutations } from '@/hooks/garage-owner-queries';
import { colors, radius, cardShadow } from '@/theme';
import { StatusBadge } from '@/components/StatusBadge';
import { EmptyState } from '@/components/EmptyState';
import { formatDateTime, formatMoney } from '@/utils/formatters';

const FILTERS = [
  { key: 'ALL', label: 'New', status: undefined as string | undefined },
  { key: 'QUOTED', label: 'Quoted', status: 'QUOTED' },
  { key: 'ACTIVE', label: 'Active', status: 'IN_PROGRESS' },
  { key: 'READY', label: 'Ready', status: 'READY' },
  { key: 'HISTORY', label: 'History', status: 'COMPLETED' },
] as const;

function vehicleLabel(job: any): string {
  const v = job.vehicle;
  if (!v) return 'Vehicle n/a';
  return [v.make, v.model, v.year].filter(Boolean).join(' ') || 'Vehicle';
}

export default function GarageJobs() {
  const { data: myGarages } = useMyGarages();
  const garageId = myGarages?.find((g) => g.verificationStatus === 'APPROVED' || g.isVerified)?.id ?? myGarages?.[0]?.id;
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>(FILTERS[0]);
  const [search, setSearch] = useState('');
  const { data: jobs, isLoading, refetch, isRefetching } = useGarageJobs({ garageId, status: filter.status, search: search || undefined });
  const mutations = useGarageMutations();

  const list = useMemo(() => {
    const all = jobs ?? [];
    if (filter.key === 'ALL') return all.filter((j: any) => j.status === 'PENDING');
    if (filter.key === 'HISTORY') return all.filter((j: any) => j.status === 'COMPLETED' || j.status === 'CANCELLED');
    return all;
  }, [jobs, filter.key]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>GARAGE PARTNER</Text>
        <Text style={styles.title}>Jobs</Text>
      </View>
      <View style={styles.searchRow}>
        <Ionicons name="search" size={18} color={colors.textMuted} />
        <TextInput style={styles.searchInput} placeholder="Search customer, plate, package…" placeholderTextColor={colors.textMuted} value={search} onChangeText={setSearch} accessibilityLabel="Search jobs" />
      </View>
      <View style={styles.filters}>
        {FILTERS.map((f) => (
          <Pressable key={f.key} onPress={() => setFilter(f)} style={[styles.chip, filter.key === f.key && styles.chipActive]} accessibilityRole="tab" accessibilityState={{ selected: filter.key === f.key }}>
            <Text style={[styles.chipText, filter.key === f.key && styles.chipTextActive]}>{f.label}</Text>
          </Pressable>
        ))}
      </View>

      {isLoading ? <ActivityIndicator color={colors.brandBlue} style={{ marginTop: 40 }} /> : (
        <FlatList
          data={list}
          keyExtractor={(item: any) => item.id ?? item.request?.id}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => { void refetch(); }} />}
          ListEmptyComponent={<EmptyState icon="construct-outline" title="No jobs here" message="Jobs matching this filter will appear here." actionLabel="Refresh" onAction={() => { void refetch(); }} />}
          renderItem={({ item: job }: any) => {
            const req = job.request ?? job;
            const id = req.id;
            const canAccept = req.status === 'PENDING';
            return (
              <Pressable style={styles.card} onPress={() => router.push({ pathname: '/garage/job/[id]', params: { id } })}>
                <View style={styles.cardTop}>
                  <View style={styles.flex}>
                    <Text style={styles.vehicle}>{vehicleLabel(job)}{job.vehicle?.licensePlate ? ` • ${job.vehicle.licensePlate}` : ''}</Text>
                    <Text style={styles.meta}>{job.customerName ?? 'Customer'}{job.customerPhone ? ` • ${job.customerPhone}` : ''}</Text>
                    <Text style={styles.meta}>{req.servicePackage ?? req.serviceType ?? 'Service request'} • {formatDateTime(req.scheduleDate ?? req.createdAt)}</Text>
                  </View>
                  <View style={styles.badgeCol}>
                    <StatusBadge status={req.status} />
                    {(job.unreadMessageCount ?? 0) > 0 ? <Text style={styles.unread}>{job.unreadMessageCount} unread</Text> : null}
                  </View>
                </View>
                {req.garageId && job.garage?.fulfillmentType === 'MOBILE_SERVICE' ? <Text style={styles.mobileBadge}>MOBILE SERVICE{job.address ? ` • ${(job.address as any).city ?? ''}` : ''}</Text> : null}
                {job.latestQuote?.total ? <Text style={styles.quoteLine}>Quote: {formatMoney(job.latestQuote.total)}</Text> : null}
                <View style={styles.actions}>
                  {canAccept ? (
                    <Pressable style={[styles.actionBtn, styles.acceptBtn]} onPress={(e) => { e.stopPropagation?.(); mutations.accept.mutate(id); }}>
                      <Text style={styles.actionTextLight}>Accept</Text>
                    </Pressable>
                  ) : null}
                  <Pressable style={[styles.actionBtn, styles.outlineBtn]} onPress={(e) => { e.stopPropagation?.(); router.push({ pathname: '/garage/quote/[id]', params: { id } }); }}>
                    <Text style={styles.actionTextBlue}>{req.status === 'QUOTED' ? 'Revise Quote' : 'Send Quote'}</Text>
                  </Pressable>
                  <Pressable style={[styles.actionBtn, styles.outlineBtn]} onPress={(e) => { e.stopPropagation?.(); router.push({ pathname: '/garage/job/[id]', params: { id } }); }}>
                    <Text style={styles.actionTextBlue}>Open Job</Text>
                  </Pressable>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  header: { paddingHorizontal: 16, paddingTop: 12, gap: 2 },
  eyebrow: { fontSize: 11, fontWeight: '800', color: colors.brandBlue, letterSpacing: 0.8 },
  title: { fontSize: 24, fontWeight: '800', color: colors.textPrimary },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginTop: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.md, paddingHorizontal: 12 },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 14, color: colors.textPrimary },
  filters: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingVertical: 12, flexWrap: 'wrap' },
  chip: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 8 },
  chipActive: { backgroundColor: colors.brandBlue, borderColor: colors.brandBlue },
  chipText: { fontSize: 13, fontWeight: '700', color: colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  listContent: { paddingHorizontal: 16, gap: 12, paddingBottom: 28 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, gap: 8, ...cardShadow },
  cardTop: { flexDirection: 'row', gap: 10 },
  badgeCol: { alignItems: 'flex-end', gap: 6 },
  vehicle: { fontSize: 15, fontWeight: '800', color: colors.textPrimary },
  meta: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  unread: { fontSize: 11, fontWeight: '800', color: colors.brandOrangeDark, backgroundColor: colors.brandOrangeSoft, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3, overflow: 'hidden' },
  mobileBadge: { alignSelf: 'flex-start', fontSize: 11, fontWeight: '800', color: colors.brandBlue, backgroundColor: colors.brandBlueSoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, overflow: 'hidden' },
  quoteLine: { fontSize: 13, fontWeight: '700', color: colors.textPrimary },
  actions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  actionBtn: { borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 10 },
  acceptBtn: { backgroundColor: colors.brandBlue },
  outlineBtn: { borderWidth: 1, borderColor: colors.brandBlue },
  actionTextLight: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  actionTextBlue: { color: colors.brandBlue, fontSize: 13, fontWeight: '800' },
});
