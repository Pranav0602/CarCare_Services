import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAdminRequest, useAdminGarages, useAdminMutations } from '@/hooks/admin-queries';
import { colors, radius, cardShadow } from '@/theme';
import { Button } from '@/components/Button';
import { StatusBadge } from '@/components/StatusBadge';
import { ConfirmReasonModal } from '@/components/ConfirmReasonModal';
import { ServiceTimeline } from '@/components/ServiceTimeline';
import { formatDateTime, formatMoney } from '@/utils/formatters';
import type { ServiceMessage } from '@/types';

const STATUSES = ['PENDING', 'QUOTED', 'ACCEPTED', 'IN_PROGRESS', 'READY', 'COMPLETED', 'CANCELLED'];
const PAYOUTS = ['UNSETTLED', 'PENDING', 'PAID', 'HELD'];

export default function AdminRequestDetail() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const { data, isLoading, refetch } = useAdminRequest(id);
  const { data: garagesData } = useAdminGarages({ verificationStatus: 'APPROVED' });
  const mutations = useAdminMutations();
  const [cancelVisible, setCancelVisible] = useState(false);
  const [overrideVisible, setOverrideVisible] = useState(false);
  const [reassignVisible, setReassignVisible] = useState(false);
  const [pickedGarage, setPickedGarage] = useState<string | undefined>(undefined);
  const [pendingPayout, setPendingPayout] = useState<string | null>(null);
  const [pickedStatus, setPickedStatus] = useState<string>('IN_PROGRESS');
  const [picker, setPicker] = useState<null | 'override' | 'reassign'>(null);

  if (isLoading) return <SafeAreaView style={styles.safe}><ActivityIndicator color={colors.navy} style={{ marginTop: 60 }} /></SafeAreaView>;
  if (!data) return <SafeAreaView style={styles.safe}><View style={styles.center}><Text style={styles.title}>Booking not found</Text><Button title="Back" onPress={() => router.back()} style={styles.mt} /></View></SafeAreaView>;

  const req = data.request ?? data;
  const messages: ServiceMessage[] = data.messages ?? [];

  const run = async (fn: () => Promise<unknown>, okMsg: string) => {
    try { await fn(); Alert.alert('Done', okMsg); void refetch(); }
    catch (err) { Alert.alert('Action failed', (err as Error)?.message ?? 'Please try again.'); }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} accessibilityLabel="Back"><Ionicons name="arrow-back" size={18} color={colors.textPrimary} /></Pressable>
          <View style={styles.flex}><Text style={styles.title}>Booking #{id.slice(0, 8)}</Text><Text style={styles.muted}>{formatDateTime(req.createdAt)}</Text></View>
          <StatusBadge status={req.status} />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Parties</Text>
          <Text style={styles.body}>Customer: {data.customerName ?? '—'} {data.customerPhone ? `• ${data.customerPhone}` : ''}</Text>
          <Text style={styles.body}>Garage: {data.garageName ?? (data.garage as any)?.name ?? '—'}</Text>
          <Text style={styles.body}>Vehicle: {[data.vehicle?.make, data.vehicle?.model, data.vehicle?.licensePlate].filter(Boolean).join(' ') || '—'}</Text>
          <Text style={styles.muted}>{req.servicePackage ?? req.serviceType} • Payout: {req.payoutStatus ?? 'UNSETTLED'}{req.totalAmount ? ` • ${formatMoney(req.totalAmount)}` : ''}</Text>
          {req.cancellationReason ? <Text style={styles.reason}>Cancellation: {req.cancellationReason}</Text> : null}
        </View>

        {data.quote ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Quote ({data.quote.status})</Text>
            {(data.quote.items ?? []).map((it: any, i: number) => (
              <View key={i} style={styles.rowBetween}><Text style={styles.body}>{it.description} ×{it.qty}</Text><Text style={styles.body}>{formatMoney(it.qty * it.unit_price)}</Text></View>
            ))}
            <View style={styles.rowBetween}><Text style={styles.bodyBold}>Total</Text><Text style={styles.bodyBold}>{formatMoney(data.quote.total)}</Text></View>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Timeline</Text>
          <ServiceTimeline status={req.status} createdAt={req.createdAt} trackingLogs={data.trackingLogs} />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Messages</Text>
          {messages.length ? messages.map((m) => (
            <View key={m.id} style={[styles.msgRow, m.senderRole === 'ADMIN' ? styles.msgAdmin : m.senderRole === 'CUSTOMER' ? styles.msgCustomer : styles.msgGarage]}>
              <Text style={styles.msgMeta}>{m.senderRole}</Text>
              <Text style={styles.body}>{m.content}</Text>
            </View>
          )) : <Text style={styles.muted}>No messages.</Text>}
          <Button title="Open chat (admin)" variant="outline" onPress={() => router.push({ pathname: '/chat/[id]', params: { id } })} />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Intervene</Text>
          {req.status === 'COMPLETED' || req.status === 'CANCELLED' ? (
            <Text style={styles.muted}>This booking is {req.status.toLowerCase()} — cancel / reassign / override are disabled{req.status === 'COMPLETED' ? ' (payout can still be updated below)' : ''}.</Text>
          ) : (
            <>
              <Button title="Force cancel booking" variant="danger" onPress={() => setCancelVisible(true)} />
              <Button title="Reassign garage" variant="outline" onPress={() => setPicker('reassign')} />
              <Button title="Override status" variant="outline" onPress={() => setPicker('override')} />
            </>
          )}
          <Text style={styles.label}>Payout status</Text>
          <View style={styles.chipRow}>
            {PAYOUTS.map((p) => (
              <Pressable
                key={p}
                disabled={req.status !== 'COMPLETED'}
                onPress={() => setPendingPayout(p)}
                style={[styles.chip, req.payoutStatus === p && styles.chipActive, req.status !== 'COMPLETED' && styles.chipDisabled]}
              >
                <Text style={[styles.chipText, req.payoutStatus === p && styles.chipTextActive]}>{p}</Text>
              </Pressable>
            ))}
          </View>
          {req.status !== 'COMPLETED' ? <Text style={styles.hint}>Payout can only be set once the booking completes.</Text> : null}
          <Text style={styles.hint}>All interventions notify both parties and are written to the audit log.</Text>
        </View>

        {picker === 'override' ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Override status to:</Text>
            <View style={styles.chipRow}>{STATUSES.map((s) => (
              <Pressable key={s} onPress={() => setPickedStatus(s)} style={[styles.chip, pickedStatus === s && styles.chipActive]}><Text style={[styles.chipText, pickedStatus === s && styles.chipTextActive]}>{s}</Text></Pressable>
            ))}</View>
            <Button title="Confirm override…" variant="outline" onPress={() => setOverrideVisible(true)} />
          </View>
        ) : null}
        {picker === 'reassign' ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Approved garages:</Text>
            {(garagesData?.garages ?? []).map((g: any) => (
              <Pressable key={g.id} onPress={() => setPickedGarage(g.id)} style={[styles.garageRow, pickedGarage === g.id && styles.garageRowActive]}>
                <Text style={styles.body}>{g.name}</Text><Text style={styles.muted}>{g.city ?? ''}</Text>
              </Pressable>
            ))}
            {(garagesData?.garages ?? []).length === 0 ? <Text style={styles.muted}>No approved garages available.</Text> : null}
            <Button title="Confirm reassignment…" variant="outline" onPress={() => setReassignVisible(true)} />
          </View>
        ) : null}
      </ScrollView>

      <ConfirmReasonModal visible={cancelVisible} title="Force cancel this booking?" message="Both customer and garage will be notified. This cannot be undone." confirmLabel="Force cancel" danger loading={mutations.cancelRequest.isPending} onCancel={() => setCancelVisible(false)} onConfirm={(reason) => { setCancelVisible(false); void run(() => mutations.cancelRequest.mutateAsync({ id, reason }), 'Booking cancelled.'); }} />
      <ConfirmReasonModal visible={overrideVisible} title={`Override status to ${pickedStatus}?`} message="Pick a status below in the list, then confirm with a reason. Tapping a status chip selects it." confirmLabel="Override status" loading={mutations.overrideStatus.isPending} onCancel={() => setOverrideVisible(false)} onConfirm={(reason) => { setOverrideVisible(false); void run(() => mutations.overrideStatus.mutateAsync({ id, status: pickedStatus, reason }), 'Status overridden.'); }} />
      <ConfirmReasonModal visible={reassignVisible} title="Reassign to another garage?" message={pickedGarage ? 'The customer and both garages will be notified. The old quote is voided.' : 'Select an approved garage first (tap a garage in the list below the modal flow).'} confirmLabel="Reassign booking" requireReason={false} loading={mutations.reassign.isPending} onCancel={() => setReassignVisible(false)} onConfirm={() => { if (!pickedGarage) { Alert.alert('Select a garage', 'Tap an approved garage chip first.'); return; } setReassignVisible(false); void run(() => mutations.reassign.mutateAsync({ id, garageId: pickedGarage }), 'Booking reassigned.'); }} />
      <ConfirmReasonModal visible={!!pendingPayout} title={`Mark payout ${pendingPayout}?`} message="This updates the garage payout status and is written to the audit log." confirmLabel="Confirm payout" requireReason={false} loading={mutations.updatePayout.isPending} onCancel={() => setPendingPayout(null)} onConfirm={() => { const p = pendingPayout; setPendingPayout(null); if (p) void run(() => mutations.updatePayout.mutateAsync({ id, payoutStatus: p }), `Payout marked ${p}.`); }} />

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', padding: 24 },
  mt: { marginTop: 12 },
  content: { padding: 16, gap: 14, paddingBottom: 36 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', ...cardShadow },
  title: { fontSize: 19, fontWeight: '800', color: colors.textPrimary },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, gap: 8, ...cardShadow },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.textPrimary },
  muted: { fontSize: 13, color: colors.textSecondary },
  body: { fontSize: 14, color: colors.textPrimary },
  bodyBold: { fontSize: 14, fontWeight: '800', color: colors.textPrimary },
  reason: { fontSize: 13, color: colors.danger, backgroundColor: colors.dangerSoft, borderRadius: radius.md, padding: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  msgRow: { borderRadius: radius.md, padding: 10, gap: 2 },
  msgCustomer: { backgroundColor: colors.brandOrangeSoft, alignSelf: 'flex-end', maxWidth: '85%' },
  msgGarage: { backgroundColor: colors.brandBlueSoft, alignSelf: 'flex-start', maxWidth: '85%' },
  msgAdmin: { backgroundColor: colors.surfaceMuted, alignSelf: 'center', maxWidth: '90%', borderWidth: 1, borderColor: colors.navy },
  msgMeta: { fontSize: 10, fontWeight: '800', color: colors.textMuted },
  label: { fontSize: 12, fontWeight: '800', color: colors.textPrimary, marginTop: 4 },
  hint: { fontSize: 12, color: colors.textMuted },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 8 },
  chipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipDisabled: { opacity: 0.4 },
  chipText: { fontSize: 12, fontWeight: '800', color: colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  pickerCard: { marginHorizontal: 16, marginBottom: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 14, gap: 10, ...cardShadow },
  garageRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  garageRowActive: { backgroundColor: colors.brandBlueSoft },
});
