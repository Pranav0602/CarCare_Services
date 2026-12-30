import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMyGarages, useGarageDashboard, useGarageJobs } from '@/hooks/garage-owner-queries';
import { garagesApi } from '@/api/endpoints';
import { useAuthStore } from '@/store/auth.store';
import { colors, radius, cardShadow } from '@/theme';
import { StatusBadge } from '@/components/StatusBadge';
import { EmptyState } from '@/components/EmptyState';

function money(n?: number) { return `₹${(n ?? 0).toLocaleString('en-IN')}`; }

export default function GarageDashboard() {
  const { data: myGarages, refetch, isLoading } = useMyGarages();
  const [selectedId, setSelectedId] = useState<string | undefined>(undefined);
  const garageId = selectedId ?? myGarages?.find((g) => g.verificationStatus === 'APPROVED' || g.isVerified)?.id ?? myGarages?.[0]?.id;
  const garage = myGarages?.find((g) => g.id === garageId);
  const { data: dash, refetch: refetchDash } = useGarageDashboard(garageId);
  const { data: pending } = useGarageJobs(garageId ? { garageId, status: 'PENDING' } : undefined);
  const logout = useAuthStore((s) => s.logout);
  const [toggling, setToggling] = useState(false);

  const counts = dash?.counts ?? {};
  const kpis = useMemo(() => [
    { label: 'New Requests', value: counts['PENDING'] ?? 0, icon: 'notifications-outline' as const },
    { label: 'Quotes Sent', value: counts['QUOTED'] ?? 0, icon: 'calculator-outline' as const },
    { label: 'In Progress', value: (counts['ACCEPTED'] ?? 0) + (counts['IN_PROGRESS'] ?? 0), icon: 'construct-outline' as const },
    { label: "Today's Jobs", value: dash?.todayJobs ?? 0, icon: 'today-outline' as const },
    { label: 'Ready', value: counts['READY'] ?? 0, icon: 'checkmark-done-outline' as const },
    { label: 'Completed', value: counts['COMPLETED'] ?? 0, icon: 'checkmark-circle-outline' as const },
  ], [counts, dash?.todayJobs]);

  if (isLoading) return <SafeAreaView style={styles.safe}><ActivityIndicator color={colors.brandBlue} style={{ marginTop: 60 }} /></SafeAreaView>;
  if (!myGarages?.length) {
    return (
      <SafeAreaView style={styles.safe}><View style={styles.center}><EmptyState icon="business-outline" title="No garage yet" message="Set up your garage profile to get verified and start receiving bookings." actionLabel="Set up garage" onAction={() => router.push('/garage/setup')} /></View></SafeAreaView>
    );
  }

  const toggleAccepting = async (value: boolean) => {
    if (!garageId) return;
    setToggling(true);
    try { await garagesApi.update(garageId, { isAcceptingOrders: value }); void refetch(); void refetchDash(); } finally { setToggling(false); }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={false} onRefresh={() => { void refetch(); void refetchDash(); }} />} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>GARAGE PARTNER</Text>
            <Text style={styles.title}>Dashboard</Text>
          </View>
          <Pressable onPress={() => { void logout(); }} style={styles.signOut} accessibilityLabel="Sign out"><Ionicons name="log-out-outline" size={20} color={colors.textSecondary} /></Pressable>
        </View>

        {myGarages.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.switcher}>
            {myGarages.map((g) => (
              <Pressable key={g.id} onPress={() => setSelectedId(g.id)} style={[styles.switchChip, g.id === garageId && styles.switchChipActive]}>
                <Text style={[styles.switchText, g.id === garageId && styles.switchTextActive]}>{g.name}</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : garage ? <Text style={styles.garageName}>{garage.name}</Text> : null}

        {garage ? (
          <View style={styles.toggleCard}>
            <View style={styles.rowBetween}>
              <View>
                <Text style={styles.toggleTitle}>Accepting orders</Text>
                <Text style={styles.muted}>{garage.isAcceptingOrders === false ? 'You are offline — new bookings are paused.' : 'Online — customers can book your garage.'}</Text>
              </View>
              <Switch value={garage.isAcceptingOrders !== false} onValueChange={(v) => { void toggleAccepting(v); }} disabled={toggling} trackColor={{ true: colors.brandBlue, false: colors.border }} />
            </View>
            <View style={styles.badgeRow}>
              <StatusBadge status={garage.verificationStatus ?? (garage.isVerified ? 'APPROVED' : 'PENDING')} />
              <Text style={styles.meta}>{garage.fulfillmentType === 'MOBILE_SERVICE' ? 'Mobile service' : 'Garage drop-off'} • {garage.city ?? garage.address ?? 'Location n/a'}</Text>
            </View>
          </View>
        ) : null}

        {(pending?.length ?? 0) > 0 || (dash?.unreadMessages ?? 0) > 0 ? (
          <Pressable style={styles.alertBanner} onPress={() => router.push('/(garage)/jobs')}>
            <Ionicons name="notifications" size={18} color={colors.brandOrangeDark} />
            <Text style={styles.alertText}>{pending?.length ?? 0} new request{(pending?.length ?? 0) === 1 ? '' : 's'} waiting • {dash?.unreadMessages ?? 0} unread message{(dash?.unreadMessages ?? 0) === 1 ? '' : 's'}</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.brandOrangeDark} />
          </Pressable>
        ) : null}

        <View style={styles.kpiGrid}>
          {kpis.map((k) => (
            <View key={k.label} style={styles.kpiCard}>
              <Ionicons name={k.icon} size={20} color={colors.brandBlue} />
              <Text style={styles.kpiValue}>{k.value}</Text>
              <Text style={styles.kpiLabel}>{k.label}</Text>
            </View>
          ))}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Earnings snapshot</Text>
          <View style={styles.earnRow}><Text style={styles.muted}>Gross revenue</Text><Text style={styles.earnValue}>{money(dash?.grossRevenue)}</Text></View>
          <View style={styles.earnRow}><Text style={styles.muted}>Platform commission ({dash?.commissionRate ?? garage?.commissionRate ?? 10}%)</Text><Text style={styles.earnValue}>{money(dash?.platformCommission)}</Text></View>
          <View style={styles.earnRow}><Text style={styles.muted}>Net earnings</Text><Text style={[styles.earnValue, { color: colors.success }]}>{money(dash?.netEarnings)}</Text></View>
          <View style={styles.earnRow}><Text style={styles.muted}>Average rating</Text><Text style={styles.earnValue}>{dash?.averageRating ? `${Number(dash.averageRating).toFixed(1)} ★ (${dash.totalReviews})` : 'No reviews yet'}</Text></View>
        </View>

        <Pressable style={styles.quickAction} onPress={() => router.push('/(garage)/jobs')}>
          <Text style={styles.quickActionText}>View incoming jobs</Text>
          <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, justifyContent: 'center', padding: 20 },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  eyebrow: { fontSize: 11, fontWeight: '800', color: colors.brandBlue, letterSpacing: 0.8 },
  title: { fontSize: 24, fontWeight: '800', color: colors.textPrimary },
  signOut: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', ...cardShadow },
  garageName: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
  switcher: { gap: 8 },
  switchChip: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 8 },
  switchChipActive: { backgroundColor: colors.brandBlue, borderColor: colors.brandBlue },
  switchText: { fontSize: 13, fontWeight: '700', color: colors.textSecondary },
  switchTextActive: { color: '#FFFFFF' },
  toggleCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, gap: 10, ...cardShadow },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  toggleTitle: { fontSize: 15, fontWeight: '800', color: colors.textPrimary },
  muted: { fontSize: 13, color: colors.textSecondary },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' },
  meta: { fontSize: 12, color: colors.textMuted },
  alertBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.warningSoft, borderRadius: radius.md, padding: 14 },
  alertText: { flex: 1, fontSize: 13, fontWeight: '700', color: colors.brandOrangeDark },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: { width: '31%', flexGrow: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 14, gap: 4, ...cardShadow },
  kpiValue: { fontSize: 22, fontWeight: '800', color: colors.textPrimary },
  kpiLabel: { fontSize: 11, fontWeight: '700', color: colors.textSecondary },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, gap: 8, ...cardShadow },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.textPrimary, marginBottom: 2 },
  earnRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  earnValue: { fontSize: 14, fontWeight: '800', color: colors.textPrimary },
  quickAction: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.brandBlue, borderRadius: radius.lg, padding: 16 },
  quickActionText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
});
