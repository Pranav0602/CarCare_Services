import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useMyGarages, useGarageDashboard, useGarageReviews, useGarageMutations } from '@/hooks/garage-owner-queries';
import { colors, radius, cardShadow } from '@/theme';
import { StatusBadge } from '@/components/StatusBadge';
import { formatDateTime } from '@/utils/formatters';

function money(n?: number) { return `₹${(n ?? 0).toLocaleString('en-IN')}`; }

export default function GarageEarnings() {
  const { data: myGarages } = useMyGarages();
  const garageId = myGarages?.find((g) => g.verificationStatus === 'APPROVED' || g.isVerified)?.id ?? myGarages?.[0]?.id;
  const { data: dash, isLoading, refetch, isRefetching } = useGarageDashboard(garageId);
  const { data: reviewsData } = useGarageReviews(garageId);
  const mutations = useGarageMutations();
  const [replyText, setReplyText] = useState<Record<string, string>>({});

  if (isLoading) return <SafeAreaView style={styles.safe}><ActivityIndicator color={colors.brandBlue} style={{ marginTop: 60 }} /></SafeAreaView>;

  const reply = (id: string) => {
    const text = (replyText[id] ?? '').trim();
    if (!text) { Alert.alert('Reply required', 'Write a reply first.'); return; }
    mutations.replyReview.mutate({ id, reply: text }, { onSuccess: () => setReplyText((p) => ({ ...p, [id]: '' })) });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => { void refetch(); }} />} showsVerticalScrollIndicator={false}>
        <Text style={styles.eyebrow}>GARAGE PARTNER</Text>
        <Text style={styles.title}>Earnings</Text>

        <View style={styles.hero}>
          <Text style={styles.heroLabel}>Net earnings</Text>
          <Text style={styles.heroValue}>{money(dash?.netEarnings)}</Text>
          <Text style={styles.heroSub}>Gross {money(dash?.grossRevenue)} • Commission {money(dash?.platformCommission)} ({dash?.commissionRate ?? 10}%)</Text>
        </View>

        <View style={styles.row}>
          <View style={styles.statCard}><Text style={styles.statValue}>{dash?.counts['COMPLETED'] ?? 0}</Text><Text style={styles.statLabel}>Completed jobs</Text></View>
          <View style={styles.statCard}><Text style={styles.statValue}>{dash?.averageRating ? Number(dash.averageRating).toFixed(1) : '—'} ★</Text><Text style={styles.statLabel}>{dash?.totalReviews ?? 0} reviews</Text></View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Payout status</Text>
          {Object.entries(dash?.payoutBreakdown ?? {}).length ? Object.entries(dash?.payoutBreakdown ?? {}).map(([k, v]: [string, number]) => (
            <View key={k} style={styles.rowBetween}><StatusBadge status={k} /><Text style={styles.muted}>{v} booking{(v as number) === 1 ? '' : 's'}</Text></View>
          )) : <Text style={styles.muted}>No payouts yet. Completed jobs settle here.</Text>}
        </View>

        <Text style={styles.sectionTitle}>Customer reviews</Text>
        {(reviewsData?.reviews ?? []).length === 0 ? <Text style={styles.muted}>No reviews yet.</Text> : (reviewsData?.reviews ?? []).map((r: any) => (
          <View key={r.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.stars}>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</Text>
              <Text style={styles.muted}>{formatDateTime(r.createdAt)}</Text>
            </View>
            {r.comment ? <Text style={styles.body}>{r.comment}</Text> : null}
            {r.garageReply ? (
              <View style={styles.replyBox}><Text style={styles.replyLabel}>Your reply</Text><Text style={styles.body}>{r.garageReply}</Text></View>
            ) : (
              <View style={styles.replyRow}>
                <TextInput style={styles.replyInput} placeholder="Reply to this review…" placeholderTextColor={colors.textMuted} value={replyText[r.id] ?? ''} onChangeText={(t) => setReplyText((p) => ({ ...p, [r.id]: t }))} accessibilityLabel="Review reply" />
                <Pressable style={styles.replyBtn} onPress={() => reply(r.id)} disabled={mutations.replyReview.isPending}><Ionicons name="send" size={16} color="#FFFFFF" /></Pressable>
              </View>
            )}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  eyebrow: { fontSize: 11, fontWeight: '800', color: colors.brandBlue, letterSpacing: 0.8 },
  title: { fontSize: 24, fontWeight: '800', color: colors.textPrimary },
  hero: { backgroundColor: colors.navy, borderRadius: radius.xl, padding: 20, gap: 4 },
  heroLabel: { fontSize: 12, fontWeight: '800', color: '#FB923C', letterSpacing: 0.6 },
  heroValue: { fontSize: 32, fontWeight: '800', color: '#FFFFFF' },
  heroSub: { fontSize: 13, color: '#CBD5E1' },
  row: { flexDirection: 'row', gap: 12 },
  statCard: { flex: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, gap: 4, ...cardShadow },
  statValue: { fontSize: 20, fontWeight: '800', color: colors.textPrimary },
  statLabel: { fontSize: 12, color: colors.textSecondary },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, gap: 8, ...cardShadow },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.textPrimary },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: colors.textPrimary, marginTop: 4 },
  muted: { fontSize: 13, color: colors.textSecondary },
  body: { fontSize: 14, color: colors.textPrimary, lineHeight: 20 },
  stars: { fontSize: 16, color: colors.amber },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  replyBox: { backgroundColor: colors.brandBlueSoft, borderRadius: radius.md, padding: 10, gap: 2 },
  replyLabel: { fontSize: 11, fontWeight: '800', color: colors.brandBlue },
  replyRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  replyInput: { flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: colors.textPrimary, backgroundColor: colors.inputBackground },
  replyBtn: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.brandBlue, alignItems: 'center', justifyContent: 'center' },
});
