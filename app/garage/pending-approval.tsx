import { useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMyGarages } from '@/hooks/garage-owner-queries';
import { useAuthStore } from '@/store/auth.store';
import { colors, radius, cardShadow } from '@/theme';
import { Button } from '@/components/Button';
import { StatusBadge } from '@/components/StatusBadge';
import { EmptyState } from '@/components/EmptyState';

const STEPS = ['PENDING', 'APPROVED'] as const;

export default function PendingApproval() {
  const { data: garages, isLoading, refetch, isRefetching } = useMyGarages();
  const loadProfile = useAuthStore((s) => s.loadProfile);
  const logout = useAuthStore((s) => s.logout);
  const [busy, setBusy] = useState(false);
  const garage = garages?.[0];

  const refresh = async () => {
    setBusy(true);
    try {
      await loadProfile();
      await refetch();
      const fresh = useAuthStore.getState().garages;
      if (fresh.some((g) => g.verificationStatus === 'APPROVED')) router.replace('/(garage)');
    } finally { setBusy(false); }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => { void refresh(); }} />}>
        <Text style={styles.eyebrow}>GARAGE PARTNER</Text>
        <Text style={styles.title}>Verification status</Text>

        {isLoading || busy ? <ActivityIndicator color={colors.brandBlue} style={{ marginTop: 40 }} /> : !garage ? (
          <EmptyState icon="business-outline" title="No garage submitted yet" message="Create your garage profile to start verification." actionLabel="Set up garage" onAction={() => router.push('/garage/setup')} />
        ) : (
          <>
            <View style={styles.tracker}>
              {STEPS.map((s, i) => {
                const done = garage.verificationStatus === 'APPROVED' || s === 'PENDING';
                const rejected = garage.verificationStatus === 'REJECTED';
                return (
                  <View key={s} style={styles.trackRow}>
                    <View style={[styles.dot, done && !rejected && styles.dotDone, rejected && i === 0 && styles.dotRejected]}>
                      {done && !rejected ? <Ionicons name="checkmark" size={12} color="#FFFFFF" /> : null}
                    </View>
                    <Text style={styles.trackLabel}>{s === 'PENDING' ? 'Submitted — under review' : 'Approved — start receiving bookings'}</Text>
                    {i < STEPS.length - 1 ? <View style={[styles.trackLine, done && !rejected && styles.trackLineDone]} /> : null}
                  </View>
                );
              })}
            </View>

            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.garageName}>{garage.name}</Text>
                <StatusBadge status={garage.verificationStatus ?? 'PENDING'} />
              </View>
              <Text style={styles.muted}>{garage.address ?? 'Address not set'} • {garage.city ?? ''}</Text>
              {garage.verificationStatus === 'REJECTED' && garage.rejectionReason ? (
                <View style={styles.reasonBox}><Text style={styles.reasonTitle}>Why was it rejected?</Text><Text style={styles.reasonText}>{garage.rejectionReason}</Text></View>
              ) : null}
              {garage.verificationStatus === 'SUSPENDED' && garage.rejectionReason ? (
                <View style={styles.reasonBox}><Text style={styles.reasonTitle}>Suspension reason</Text><Text style={styles.reasonText}>{garage.rejectionReason}</Text></View>
              ) : null}
              {garage.verificationStatus === 'PENDING' ? <Text style={styles.muted}>Our team typically reviews within 1-2 business days. You will get a push notification when there is an update.</Text> : null}
            </View>

            {garage.verificationStatus === 'REJECTED' ? (
              <Button title="Edit & resubmit verification" onPress={() => router.push('/(garage)/profile')} />
            ) : null}
            <Button title={busy ? 'Checking…' : 'Refresh status'} variant="outline" loading={busy} onPress={() => { void refresh(); }} />
            <Pressable onPress={() => router.push('/(garage)/profile')} style={styles.link}><Text style={styles.linkText}>Edit garage profile</Text></Pressable>
          </>
        )}

        <Pressable onPress={() => { void logout(); }} style={styles.signOut}><Text style={styles.signOutText}>Sign out</Text></Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  eyebrow: { fontSize: 11, fontWeight: '800', color: colors.brandBlue, letterSpacing: 0.8 },
  title: { fontSize: 24, fontWeight: '800', color: colors.textPrimary },
  tracker: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, gap: 0, ...cardShadow },
  trackRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  dot: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  dotDone: { backgroundColor: colors.success },
  dotRejected: { backgroundColor: colors.danger },
  trackLabel: { fontSize: 14, fontWeight: '700', color: colors.textPrimary, paddingTop: 3, flex: 1 },
  trackLine: { position: 'absolute', left: 12, top: 28, width: 2, height: 22, backgroundColor: colors.border },
  trackLineDone: { backgroundColor: colors.success },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, gap: 8, ...cardShadow },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  garageName: { fontSize: 16, fontWeight: '800', color: colors.textPrimary },
  muted: { fontSize: 13, color: colors.textSecondary, lineHeight: 19 },
  reasonBox: { backgroundColor: colors.dangerSoft, borderRadius: radius.md, padding: 12, gap: 4 },
  reasonTitle: { fontSize: 12, fontWeight: '800', color: colors.danger },
  reasonText: { fontSize: 13, color: colors.textPrimary },
  link: { alignItems: 'center', paddingVertical: 6 },
  linkText: { color: colors.brandBlue, fontSize: 14, fontWeight: '700' },
  signOut: { alignItems: 'center', paddingVertical: 10 },
  signOutText: { color: colors.danger, fontSize: 14, fontWeight: '700' },
});
