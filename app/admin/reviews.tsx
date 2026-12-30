import { useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAdminReviews, useAdminMutations } from '@/hooks/admin-queries';
import { colors, radius, cardShadow } from '@/theme';
import { EmptyState } from '@/components/EmptyState';
import { formatDateTime } from '@/utils/formatters';

export default function AdminReviews() {
  const [hiddenOnly, setHiddenOnly] = useState(false);
  const [lowOnly, setLowOnly] = useState(false);
  const { data, isLoading, refetch, isRefetching } = useAdminReviews({ isHidden: hiddenOnly || undefined });
  const mutations = useAdminMutations();
  const reviews = (data?.reviews ?? []).filter((r: any) => !lowOnly || r.rating <= 2);

  const toggleVisibility = async (id: string, currentlyHidden: boolean) => {
    try { await mutations.setReviewVisibility.mutateAsync({ id, isHidden: !currentlyHidden }); void refetch(); }
    catch (err) { Alert.alert('Could not update', (err as Error)?.message ?? 'Please try again.'); }
  };
  const remove = (id: string) => {
    Alert.alert('Delete review', 'This permanently deletes the review and recalculates the garage rating.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { void mutations.deleteReview.mutateAsync(id).then(() => refetch()).catch((e) => Alert.alert('Could not delete', (e as Error)?.message ?? 'Please try again.')); } },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.headerRow}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} accessibilityLabel="Back"><Ionicons name="arrow-back" size={18} color={colors.textPrimary} /></Pressable>
        <Text style={styles.title}>Review Moderation</Text>
      </View>
      <View style={styles.switchRow}>
        <Text style={styles.switchLabel}>Hidden only</Text>
        <Switch value={hiddenOnly} onValueChange={setHiddenOnly} trackColor={{ true: colors.navy, false: colors.border }} accessibilityLabel="Hidden only" />
        <Text style={styles.switchLabel}>Low rating (≤2★)</Text>
        <Switch value={lowOnly} onValueChange={setLowOnly} trackColor={{ true: colors.navy, false: colors.border }} accessibilityLabel="Low rating only" />
      </View>
      {isLoading ? <ActivityIndicator color={colors.navy} style={{ marginTop: 40 }} /> : (
        <FlatList
          data={reviews}
          keyExtractor={(r: any) => r.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => { void refetch(); }} />}
          ListEmptyComponent={<EmptyState icon="star-outline" title="No reviews match" message="Try different moderation filters." />}
          renderItem={({ item: r }: any) => (
            <View style={[styles.card, r.isHidden && styles.cardHidden]}>
              <View style={styles.rowBetween}>
                <Text style={styles.stars}>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</Text>
                <Text style={styles.muted}>{formatDateTime(r.createdAt)}{r.isHidden ? ' • HIDDEN' : ''}</Text>
              </View>
              {r.comment ? <Text style={styles.body}>{r.comment}</Text> : <Text style={styles.muted}>No comment</Text>}
              {r.garageReply ? <Text style={styles.reply}>Garage reply: {r.garageReply}</Text> : null}
              <View style={styles.actionRow}>
                <Pressable style={styles.actionBtn} onPress={() => { void toggleVisibility(r.id, !!r.isHidden); }}><Text style={styles.actionText}>{r.isHidden ? 'Unhide' : 'Hide'}</Text></Pressable>
                <Pressable style={[styles.actionBtn, styles.dangerBtn]} onPress={() => remove(r.id)}><Text style={styles.dangerText}>Delete</Text></Pressable>
              </View>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 12 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', ...cardShadow },
  title: { fontSize: 20, fontWeight: '800', color: colors.textPrimary },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 14, flexWrap: 'wrap' },
  switchLabel: { fontSize: 13, fontWeight: '700', color: colors.textPrimary },
  list: { paddingHorizontal: 16, gap: 12, paddingBottom: 28 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, gap: 8, ...cardShadow },
  cardHidden: { opacity: 0.65 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  stars: { fontSize: 16, color: colors.amber },
  muted: { fontSize: 12, color: colors.textSecondary },
  body: { fontSize: 14, color: colors.textPrimary, lineHeight: 20 },
  reply: { fontSize: 13, color: colors.textSecondary, backgroundColor: colors.background, borderRadius: radius.md, padding: 10 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
  actionBtn: { borderWidth: 1, borderColor: colors.navy, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 9 },
  actionText: { fontSize: 13, fontWeight: '800', color: colors.navy },
  dangerBtn: { borderColor: colors.danger },
  dangerText: { fontSize: 13, fontWeight: '800', color: colors.danger },
});
