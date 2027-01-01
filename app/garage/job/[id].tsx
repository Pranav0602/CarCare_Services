import { useState } from 'react';
import { ActivityIndicator, Alert, Image, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { serviceRequestsApi, uploadsApi } from '@/api/endpoints';
import { useGarageJob, useGarageMutations } from '@/hooks/garage-owner-queries';
import { colors, radius, cardShadow } from '@/theme';
import { Button } from '@/components/Button';
import { StatusBadge } from '@/components/StatusBadge';
import { ServiceTimeline } from '@/components/ServiceTimeline';
import { BookingTrackingMap } from '@/components/BookingTrackingMap';
import { ConfirmReasonModal } from '@/components/ConfirmReasonModal';
import { PhotoPicker, type PickableAsset } from '@/components/PhotoPicker';
import { uploadPendingPhotos } from '@/utils/upload';
import { formatDateTime, formatMoney } from '@/utils/formatters';
import type { ServiceStageName } from '@/types';

// Mirrors the server transition DSL: QUOTED waits for the customer's quote
// approval (→ ACCEPTED) before work can start.
const NEXT_STAGES: Record<string, ServiceStageName[]> = {
  PENDING: ['QUOTED'],
  QUOTED: [],
  ACCEPTED: ['IN_PROGRESS'],
  IN_PROGRESS: ['READY'],
  READY: ['COMPLETED'],
};

export default function GarageJobDetail() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const { data: job, isLoading, refetch } = useGarageJob(id);
  const { data: trackingLogs } = useQuery({ queryKey: ['service-requests', id, 'tracking-logs'], queryFn: () => serviceRequestsApi.trackingLogs(id), enabled: !!id });
  const mutations = useGarageMutations();
  const [remarks, setRemarks] = useState('');
  const [photos, setPhotos] = useState<PickableAsset[]>([]);
  const [stageBusy, setStageBusy] = useState(false);
  const [cancelVisible, setCancelVisible] = useState(false);

  if (isLoading) return <SafeAreaView style={styles.safe}><ActivityIndicator color={colors.brandBlue} style={{ marginTop: 60 }} /></SafeAreaView>;
  if (!job) {
    return (
      <SafeAreaView style={styles.safe}><View style={styles.center}>
        <Text style={styles.title}>Job not found</Text>
        <Button title="Back to jobs" onPress={() => router.back()} style={styles.mt} />
      </View></SafeAreaView>
    );
  }

  const req = job.request ?? job;
  const vehicle = job.vehicle;
  const address = job.address as any;
  const quote = job.latestQuote;
  const nextStages = NEXT_STAGES[req.status] ?? [];
  const isMobile = (job.garage as any)?.fulfillmentType === 'MOBILE_SERVICE';

  const callCustomer = () => {
    const phone = job.customerPhone ?? job.customer?.phone;
    if (!phone) { Alert.alert('No phone available', 'This customer has not shared a phone number.'); return; }
    void Linking.openURL(`tel:${phone}`).catch(() => Alert.alert('Could not place call'));
  };

  const openMaps = () => {
    if (address?.latitude != null && address?.longitude != null) {
      void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${address.latitude},${address.longitude}`);
    } else if (address) {
      const q = encodeURIComponent([address.addressLine1, address.city].filter(Boolean).join(' '));
      void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${q}`);
    }
  };

  const advance = async (stage: ServiceStageName) => {
    setStageBusy(true);
    try {
      let mediaUrls: string[] | undefined;
      if (photos.length) {
        const type = stage === 'COMPLETED' ? 'invoice' : 'garage-media';
        try {
          mediaUrls = await uploadPendingPhotos(uploadsApi, req.garageId, photos, type as never);
        } catch {
          mediaUrls = undefined;
        }
        if (!mediaUrls?.length) {
          Alert.alert('Photos failed to upload', 'Your proof photos could not be uploaded, so the stage was not updated. Check your connection and try again.');
          return;
        }
      } else if (stage === 'COMPLETED') {
        Alert.alert('Proof photos required', 'Add at least one proof-of-work photo before marking this job completed.');
        return;
      }
      await mutations.markStage.mutateAsync({ id, dto: { stage, remarks: remarks.trim() || undefined, mediaUrls } });
      setRemarks('');
      setPhotos([]);
      void refetch();
    } catch (err) {
      Alert.alert('Could not update stage', (err as Error)?.message ?? 'Please try again.');
    } finally { setStageBusy(false); }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} accessibilityLabel="Back"><Ionicons name="arrow-back" size={18} color={colors.textPrimary} /></Pressable>
          <View style={styles.flex}>
            <Text style={styles.title}>Job Console</Text>
            <Text style={styles.muted}>#{id.slice(0, 8)}</Text>
          </View>
          <StatusBadge status={req.status} />
        </View>

        {(job.garage?.latitude != null || address?.latitude != null) ? (
          <BookingTrackingMap
            garageLocation={
              job.garage?.latitude != null && job.garage?.longitude != null
                ? { latitude: job.garage.latitude, longitude: job.garage.longitude }
                : null
            }
            customerLocation={
              address?.latitude != null && address?.longitude != null
                ? { latitude: address.latitude, longitude: address.longitude }
                : null
            }
            garageLabel={job.garage?.name ?? 'Your garage'}
            customerLabel={job.customerName ?? 'Customer'}
            statusLabel={req.status.replace(/_/g, ' ')}
            onNavigate={openMaps}
          />
        ) : null}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Customer</Text>
          <Text style={styles.body}>{job.customerName ?? 'Customer'}{job.customerPhone ? ` • ${job.customerPhone}` : ''}</Text>
          <View style={styles.actionRow}>
            <Pressable style={[styles.smallBtn, styles.callBtn]} onPress={callCustomer}><Ionicons name="call" size={16} color="#047857" /><Text style={styles.smallBtnTextDark}>Call</Text></Pressable>
            <Pressable style={[styles.smallBtn, styles.chatBtn]} onPress={() => router.push({ pathname: '/chat/[id]', params: { id } })}><Ionicons name="chatbox-ellipses-outline" size={16} color={colors.brandBlue} /><Text style={styles.smallBtnTextBlue}>Chat{job.unreadMessageCount ? ` (${job.unreadMessageCount})` : ''}</Text></Pressable>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Vehicle</Text>
          <Text style={styles.body}>{[vehicle?.make, vehicle?.model, vehicle?.year].filter(Boolean).join(' ') || 'Vehicle n/a'}</Text>
          <Text style={styles.muted}>{[vehicle?.licensePlate, vehicle?.fuelType, vehicle?.mileage != null ? `${vehicle.mileage} km` : null].filter(Boolean).join(' • ')}</Text>
          <Text style={styles.muted}>{req.servicePackage ?? req.serviceType} • Scheduled {formatDateTime(req.scheduleDate ?? req.createdAt)}</Text>
          {req.notes ? <Text style={styles.body}>Issue: {req.notes}</Text> : null}
          {req.issueImages?.length ? (
            <View style={styles.photoRow}>
              {req.issueImages.map((uri: string, i: number) => (
                <Image key={`${uri}-${i}`} source={{ uri }} style={styles.photoThumb} resizeMode="cover" accessibilityLabel={`Customer photo ${i + 1}`} />
              ))}
            </View>
          ) : null}
        </View>

        {isMobile || address ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Service address (mobile job)</Text>
            <Text style={styles.body}>{[address?.addressLine1, address?.addressLine2, address?.city].filter(Boolean).join(', ') || 'See customer address'}</Text>
            {address?.deliveryInstructions ? <Text style={styles.muted}>Notes: {address.deliveryInstructions}</Text> : null}
            <Pressable style={[styles.smallBtn, styles.chatBtn, styles.mt]} onPress={openMaps}><Ionicons name="map-outline" size={16} color={colors.brandBlue} /><Text style={styles.smallBtnTextBlue}>Open in Maps</Text></Pressable>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Quote</Text>
          {quote ? (
            <>
              {(quote.items ?? []).map((it: any, i: number) => (
                <View key={i} style={styles.rowBetween}><Text style={styles.body}>{it.description} ×{it.qty}</Text><Text style={styles.body}>{formatMoney(it.qty * it.unit_price)}</Text></View>
              ))}
              <View style={[styles.rowBetween, styles.totalRow]}><Text style={styles.bodyBold}>Total</Text><Text style={styles.bodyBold}>{formatMoney(quote.total)}</Text></View>
              <StatusBadge status={quote.status} />
            </>
          ) : <Text style={styles.muted}>No quote sent yet.</Text>}
          <Button title={quote ? 'Revise quote' : 'Send quote'} variant="outline" onPress={() => router.push({ pathname: '/garage/quote/[id]', params: { id } })} />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Progress</Text>
          <ServiceTimeline status={req.status} createdAt={req.createdAt} trackingLogs={trackingLogs ?? (job as any).trackingLogs} />
        </View>

        {req.status === 'QUOTED' ? (
          <View style={styles.card}>
            <Text style={styles.body}>Waiting for the customer to approve your quote. You can revise it anytime from the Quote card above.</Text>
          </View>
        ) : null}

        {nextStages.length ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Update stage</Text>
            <TextInput style={styles.input} placeholder="Remarks for customer (optional)" placeholderTextColor={colors.textMuted} value={remarks} onChangeText={setRemarks} multiline accessibilityLabel="Stage remarks" />
            <PhotoPicker assets={photos} onChange={setPhotos} label="Proof of work photos" max={4} />
            {nextStages.map((stage) => (
              <Button key={stage} title={stageBusy ? 'Updating…' : `Mark ${stage.replace(/_/g, ' ')}`} loading={stageBusy} onPress={() => { void advance(stage); }} />
            ))}
          </View>
        ) : null}

        {req.status === 'PENDING' ? (
          <Button
            title={mutations.accept.isPending ? 'Accepting…' : 'Accept request'}
            loading={mutations.accept.isPending}
            onPress={() => {
              mutations.accept.mutate(id, {
                onSuccess: () => { void refetch(); },
                onError: (e) => Alert.alert('Could not accept request', (e as Error)?.message ?? 'Please try again.'),
              });
            }}
          />
        ) : null}

        {req.status !== 'COMPLETED' && req.status !== 'CANCELLED' ? (
          <Button title="Decline / cancel job" variant="danger" onPress={() => setCancelVisible(true)} />
        ) : null}
        {req.cancellationReason ? <Text style={styles.cancelReason}>Cancelled: {req.cancellationReason}</Text> : null}
      </ScrollView>

      <ConfirmReasonModal
        visible={cancelVisible}
        title="Decline this job?"
        message="The customer will be notified with your reason."
        confirmLabel="Decline job"
        danger
        loading={mutations.garageCancel.isPending}
        onCancel={() => setCancelVisible(false)}
        onConfirm={(reason) => {
          mutations.garageCancel.mutate({ id, reason }, {
            onSuccess: () => { setCancelVisible(false); void refetch(); },
            onError: (e) => Alert.alert('Could not cancel', (e as Error)?.message ?? 'Please try again.'),
          });
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', padding: 24 },
  mt: { marginTop: 10 },
  content: { padding: 16, gap: 14, paddingBottom: 36 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', ...cardShadow },
  title: { fontSize: 20, fontWeight: '800', color: colors.textPrimary },
  muted: { fontSize: 13, color: colors.textSecondary },
  body: { fontSize: 14, color: colors.textPrimary, lineHeight: 20 },
  bodyBold: { fontSize: 14, fontWeight: '800', color: colors.textPrimary },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, gap: 8, ...cardShadow },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.textPrimary },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  smallBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 10 },
  callBtn: { backgroundColor: colors.successSoft },
  chatBtn: { backgroundColor: colors.brandBlueSoft },
  smallBtnTextDark: { fontSize: 13, fontWeight: '800', color: '#047857' },
  smallBtnTextBlue: { fontSize: 13, fontWeight: '800', color: colors.brandBlue },
  photoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photoThumb: { width: 72, height: 72, borderRadius: 10, backgroundColor: colors.surfaceMuted },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totalRow: { borderTopWidth: 1, borderTopColor: colors.borderLight, paddingTop: 8 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: colors.textPrimary, backgroundColor: colors.inputBackground, minHeight: 64, textAlignVertical: 'top' },
  cancelReason: { fontSize: 13, color: colors.danger, backgroundColor: colors.dangerSoft, borderRadius: radius.md, padding: 12 },
});
