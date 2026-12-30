import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAdminDashboard } from '@/hooks/admin-queries';
import { colors, radius, cardShadow } from '@/theme';
import { EmptyState } from '@/components/EmptyState';

function money(n?: number) { return `₹${(n ?? 0).toLocaleString('en-IN')}`; }

export default function AdminOverview() {
  const { data: dash, isLoading, error, refetch, isRefetching } = useAdminDashboard();

  if (isLoading) return <SafeAreaView style={styles.safe}><ActivityIndicator color={colors.navy} style={{ marginTop: 60 }} /></SafeAreaView>;
  if (error || !dash) {
    return (
      <SafeAreaView style={styles.safe}><View style={{ flex: 1, justifyContent: 'center' }}>
        <EmptyState icon="cloud-offline-outline" title="Could not load dashboard" message={(error as Error)?.message ?? 'Check your connection and try again.'} actionLabel="Retry" onAction={() => { void refetch(); }} />
      </View></SafeAreaView>
    );
  }

  const kpis = [
    { label: 'Total Users', value: dash.totalUsers, icon: 'people-outline' as const, sub: `${dash.usersByRole['GARAGE_OWNER'] ?? 0} partners • ${dash.usersByRole['CUSTOMER'] ?? 0} customers` },
    { label: 'Active Bookings', value: Object.entries(dash.requestsByStatus).filter(([k]) => !['COMPLETED', 'CANCELLED'].includes(k)).reduce((s, [, v]) => s + v, 0), icon: 'calendar-outline' as const, sub: `${dash.totalRequests} total requests` },
    { label: 'Completed Revenue', value: money(dash.completedRevenue), icon: 'cash-outline' as const, sub: `Commission ${money(dash.estimatedCommission)}` },
    { label: 'Cancellation Rate', value: `${dash.cancellationRate}%`, icon: 'close-circle-outline' as const, sub: `Stale pending: ${dash.stalePendingRequests}` },
  ];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => { void refetch(); }} />} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <Text style={styles.heroEyebrow}>PLATFORM ADMIN</Text>
          <Text style={styles.heroTitle}>Overview</Text>
          <Text style={styles.heroSub}>{dash.pendingGarages} garage{dash.pendingGarages === 1 ? '' : 's'} awaiting verification</Text>
        </View>

        {dash.pendingGarages > 0 ? (
          <Pressable style={styles.alert} onPress={() => router.push('/(admin)/garages')}>
            <Ionicons name="alert-circle" size={20} color={colors.warning} />
            <Text style={styles.alertText}>{dash.pendingGarages} garage(s) pending verification — review now</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.warning} />
          </Pressable>
        ) : null}
        {dash.stalePendingRequests > 0 ? (
          <Pressable style={styles.alert} onPress={() => router.push('/(admin)/bookings')}>
            <Ionicons name="time-outline" size={20} color={colors.warning} />
            <Text style={styles.alertText}>{dash.stalePendingRequests} stale booking(s) need attention</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.warning} />
          </Pressable>
        ) : null}

        <View style={styles.grid}>
          {kpis.map((k) => (
            <View key={k.label} style={styles.kpiCard}>
              <Ionicons name={k.icon} size={20} color={colors.navy} />
              <Text style={styles.kpiValue}>{k.value}</Text>
              <Text style={styles.kpiLabel}>{k.label}</Text>
              <Text style={styles.kpiSub}>{k.sub}</Text>
            </View>
          ))}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Garages by verification</Text>
          {Object.entries(dash.garagesByVerificationStatus).map(([k, v]) => (
            <View key={k} style={styles.rowBetween}><Text style={styles.muted}>{k}</Text><Text style={styles.value}>{v}</Text></View>
          ))}
          <Text style={styles.muted}>Requests (7d): {dash.trends.last7Days} • (30d): {dash.trends.last30Days} • Visible reviews: {dash.visibleReviews}</Text>
        </View>

        <View style={styles.quickRow}>
          <Pressable style={styles.quickBtn} onPress={() => router.push('/(admin)/garages')}><Ionicons name="business" size={18} color="#FFFFFF" /><Text style={styles.quickText}>Garages</Text></Pressable>
          <Pressable style={styles.quickBtn} onPress={() => router.push('/(admin)/bookings')}><Ionicons name="calendar" size={18} color="#FFFFFF" /><Text style={styles.quickText}>Bookings</Text></Pressable>
          <Pressable style={styles.quickBtn} onPress={() => router.push('/(admin)/users')}><Ionicons name="people" size={18} color="#FFFFFF" /><Text style={styles.quickText}>Users</Text></Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  hero: { backgroundColor: colors.navy, borderRadius: radius.xl, padding: 20, gap: 4 },
  heroEyebrow: { fontSize: 11, fontWeight: '800', color: '#FB923C', letterSpacing: 0.8 },
  heroTitle: { fontSize: 26, fontWeight: '800', color: '#FFFFFF' },
  heroSub: { fontSize: 13, color: '#CBD5E1' },
  alert: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.warningSoft, borderRadius: radius.md, padding: 14 },
  alertText: { flex: 1, fontSize: 13, fontWeight: '700', color: colors.warning },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: { width: '48%', flexGrow: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 14, gap: 3, ...cardShadow },
  kpiValue: { fontSize: 20, fontWeight: '800', color: colors.textPrimary, marginTop: 4 },
  kpiLabel: { fontSize: 12, fontWeight: '800', color: colors.textPrimary },
  kpiSub: { fontSize: 11, color: colors.textSecondary },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, gap: 8, ...cardShadow },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.textPrimary },
  muted: { fontSize: 13, color: colors.textSecondary },
  value: { fontSize: 14, fontWeight: '800', color: colors.textPrimary },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  quickRow: { flexDirection: 'row', gap: 10 },
  quickBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: colors.navy, borderRadius: radius.md, paddingVertical: 13 },
  quickText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
});
