import { ScrollView, StyleSheet, Text, TouchableOpacity, View, Alert, Linking } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useMemo } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { ServiceTimeline } from '@/components/ServiceTimeline';
import { QuoteReview } from '@/components/QuoteReview';
import { useServiceRequest, useQuotes, useMessages, useVehicles, useGarage } from '@/hooks/queries';
import { useQuery } from '@tanstack/react-query';
import { serviceRequestsApi } from '@/api/endpoints';
import { STATUS_LABELS } from '@/constants/services';
import { formatDateTime, formatMoney, formatVehicleLabel } from '@/utils/formatters';
import { colors, radius, cardShadow } from '@/theme';

const TRACK_STEPS = ['Requested', 'Quote', 'In Progress', 'Ready'] as const;

function trackStepIndex(status: string): number {
  switch (status) {
    case 'PENDING':
      return 0;
    case 'QUOTED':
      return 1;
    case 'ACCEPTED':
    case 'IN_PROGRESS':
      return 2;
    case 'READY':
    case 'COMPLETED':
      return 3;
    default:
      return 0;
  }
}

export default function BookingDetail() {
  const params = useLocalSearchParams<{ id?: string }>();
  const requestId = typeof params.id === 'string' ? params.id : '';

  const { data: request, isLoading } = useServiceRequest(requestId);
  const { data: quotes } = useQuotes(requestId);
  const { data: messages } = useMessages(requestId);
  const { data: vehicles } = useVehicles();
  const { data: garageData } = useGarage(request?.garageId);
  const { data: trackingLogs } = useQuery({ queryKey: ['service-requests', requestId, 'tracking-logs'], queryFn: () => serviceRequestsApi.trackingLogs(requestId), enabled: !!requestId, refetchInterval: 5000 });

  const vehicle = useMemo(() => vehicles?.find((v) => v.id === request?.vehicleId), [vehicles, request?.vehicleId]);
  const garage = garageData?.garage;

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.container}>
          <Text style={styles.title}>Service Status</Text>
          <Text style={styles.loading}>Loading…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!request) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.container}>
          <Text style={styles.title}>Service Status</Text>
          <Text style={styles.loading}>Service request not found.</Text>
          <TouchableOpacity style={styles.backPill} onPress={() => router.back()}>
            <Text style={styles.backPillText}>Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const quote = quotes?.[0];
  const isPendingOrQuoted = request.status === 'PENDING' || request.status === 'QUOTED';
  const canChat = request.status !== 'COMPLETED' && request.status !== 'CANCELLED';
  const isLive = request.status !== 'COMPLETED' && request.status !== 'CANCELLED';
  const isDone = request.status === 'COMPLETED';
  const stepIdx = request.status === 'CANCELLED' ? -1 : trackStepIndex(request.status);

  const onCall = () => {
    const phone = garage?.phone;
    if (!phone) {
      Alert.alert('No phone available', 'This garage has not shared a phone number yet. Use chat instead.');
      return;
    }
    void Linking.openURL(`tel:${phone}`).catch(() => Alert.alert('Could not place call', 'Please try again from your phone app.'));
  };

  const onPartsInfo = () => {
    const lines = [
      request.servicePackage ? `Package: ${request.servicePackage}` : null,
      request.notes?.trim() ? request.notes.trim() : null,
    ].filter(Boolean);
    Alert.alert('Service & Parts', lines.length ? lines.join('\n\n') : 'No parts note was added to this booking. The garage will confirm parts in their quote.');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} accessibilityLabel="Go back">
            <Ionicons name="arrow-back" size={18} color={colors.textPrimary} />
          </TouchableOpacity>
          <Text style={styles.title}>Service Status</Text>
          <View style={[styles.livePill, isDone && styles.livePillDone]}>
            <View style={[styles.liveDot, isDone && styles.liveDotDone]} />
            <Text style={styles.livePillText}>{isDone ? 'Completed' : isLive ? 'Live' : 'Cancelled'}</Text>
          </View>
        </View>

        {/* Tracking hero (prototype navy ETA card, real status data) */}
        <View style={styles.heroCard}>
          <Text style={styles.heroEyebrow}>{isDone ? 'Service Complete' : isLive ? 'Live Tracking' : 'Booking Cancelled'}</Text>
          <Text style={styles.heroTitle}>{STATUS_LABELS[request.status] ?? request.status}</Text>
          <Text style={styles.heroSub}>
            {[request.garageName, vehicle ? formatVehicleLabel(vehicle) : null].filter(Boolean).join(' • ')}
          </Text>
          <View style={styles.heroMetaRow}>
            {request.scheduleDate ? <Text style={styles.heroMeta}>Scheduled: {formatDateTime(request.scheduleDate)}</Text> : null}
            {request.totalAmount ? <Text style={styles.heroMetaPrice}>{formatMoney(request.totalAmount)}</Text> : null}
          </View>
          {request.servicePackage ? <Text style={styles.heroPackage}>{request.servicePackage}</Text> : null}
          <Text style={styles.heroId}>ID: {request.id.slice(0, 16)}</Text>
        </View>

        {/* Quick actions (prototype Call / Chat / Parts) */}
        <View style={styles.actionsRow}>
          <TouchableOpacity style={[styles.actionBtn, styles.actionCall]} onPress={onCall} accessibilityLabel="Call garage">
            <Ionicons name="call" size={16} color="#047857" />
            <Text style={[styles.actionText, styles.actionCallText]}>Call</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, styles.actionChat]}
            onPress={() => router.push({ pathname: '/chat/[id]', params: { id: request.id } })}
            disabled={!canChat}
            accessibilityLabel="Chat with mechanic"
          >
            <Ionicons name="chatbox-ellipses-outline" size={16} color={colors.brandBlue} />
            <Text style={[styles.actionText, styles.actionChatText]}>Chat</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.actionBtn, styles.actionParts]} onPress={onPartsInfo} accessibilityLabel="View parts information">
            <Ionicons name="cube-outline" size={16} color={colors.brandOrange} />
            <Text style={styles.actionText}>Parts</Text>
          </TouchableOpacity>
        </View>

        {/* Horizontal stepper */}
        {stepIdx >= 0 ? (
          <View style={styles.card}>
            <View style={styles.stepperRow}>
              {TRACK_STEPS.map((label, i) => {
                const done = i < stepIdx || isDone;
                const active = i === stepIdx && !isDone;
                return (
                  <View key={label} style={styles.stepCol}>
                    <View style={[styles.stepCircle, (done || active) && styles.stepCircleActive]}>
                      {done ? (
                        <Ionicons name="checkmark" size={11} color="#FFFFFF" />
                      ) : (
                        <Text style={[styles.stepNum, active && styles.stepNumActive]}>{i + 1}</Text>
                      )}
                    </View>
                    <Text style={[styles.stepLabel, (done || active) && styles.stepLabelActive]} numberOfLines={1}>
                      {label}
                    </Text>
                    {i < TRACK_STEPS.length - 1 ? <View style={[styles.stepLine, i < stepIdx || isDone ? styles.stepLineDone : null]} /> : null}
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Service Timeline</Text>
          <ServiceTimeline status={request.status} createdAt={request.createdAt} trackingLogs={trackingLogs} />
        </View>

        {quote && isPendingOrQuoted ? (
          <QuoteReview
            quote={quote}
            request={request}
            onApprove={() => {
              void (async () => {
                const { serviceRequestsApi } = await import('@/api/endpoints');
                await serviceRequestsApi.approveQuote(request.id);
              })();
            }}
            onReject={() => {
              void (async () => {
                const { serviceRequestsApi } = await import('@/api/endpoints');
                await serviceRequestsApi.rejectQuote(request.id);
              })();
            }}
            onNegotiate={() => {
              router.push({ pathname: '/chat/[id]', params: { id: request.id } });
            }}
            onContactMechanic={() => {
              router.push({ pathname: '/chat/[id]', params: { id: request.id } });
            }}
            hasMessages={(messages?.length ?? 0) > 0}
          />
        ) : null}

        {canChat ? (
          <TouchableOpacity style={styles.chatButton} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: request.id } })}>
            <Ionicons name="chatbox-ellipses-outline" color="#FFFFFF" size={18} />
            <Text style={styles.chatLabel}>Chat with Mechanic</Text>
          </TouchableOpacity>
        ) : null}

        {request.issueImages?.length ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Damage photos</Text>
            {request.issueImages.map((uri, i) => (
              <Text key={i} style={styles.photoHint} numberOfLines={1}>
                {uri.slice(0, 80)}…
              </Text>
            ))}
          </View>
        ) : null}

        {messages?.length ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Messages</Text>
            {messages.map((m) => (
              <View key={m.id} style={[styles.msgRow, m.senderRole === 'CUSTOMER' ? styles.msgRowMine : styles.msgRowTheirs]}>
                <Text style={styles.msgText}>{m.content}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
  container: { flex: 1, padding: 16, gap: 12 },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', ...cardShadow },
  title: { fontSize: 18, fontWeight: '800', color: colors.textPrimary, flex: 1 },
  livePill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.navy, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  livePillDone: { backgroundColor: colors.success },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FB923C' },
  liveDotDone: { backgroundColor: '#FFFFFF' },
  livePillText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  backPill: { alignSelf: 'flex-start', backgroundColor: colors.brandOrange, borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 10 },
  backPillText: { color: '#FFFFFF', fontWeight: '700' },
  loading: { color: colors.textSecondary, fontSize: 14 },
  heroCard: { backgroundColor: colors.navy, borderRadius: radius.xxl, padding: 20, gap: 4, overflow: 'hidden' },
  heroEyebrow: { fontSize: 10, fontWeight: '800', color: '#FB923C', textTransform: 'uppercase', letterSpacing: 0.8 },
  heroTitle: { fontSize: 18, fontWeight: '800', color: '#FFFFFF', marginTop: 2 },
  heroSub: { fontSize: 12, color: '#CBD5E1' },
  heroMetaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, gap: 8 },
  heroMeta: { fontSize: 11, color: '#94A3B8', flex: 1 },
  heroMetaPrice: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  heroPackage: { fontSize: 12, fontWeight: '700', color: '#FED7AA', marginTop: 6 },
  heroId: { fontSize: 10, fontWeight: '600', color: '#64748B', marginTop: 6 },
  actionsRow: { flexDirection: 'row', gap: 8 },
  actionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: radius.md, paddingVertical: 11 },
  actionCall: { backgroundColor: colors.successSoft },
  actionChat: { backgroundColor: colors.brandBlueSoft },
  actionParts: { backgroundColor: colors.surfaceMuted },
  actionText: { fontSize: 11, fontWeight: '800', color: colors.textPrimary },
  actionCallText: { color: '#047857' },
  actionChatText: { color: '#1D4ED8' },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, gap: 8, ...cardShadow },
  cardTitle: { fontSize: 13, fontWeight: '800', color: colors.textPrimary },
  stepperRow: { flexDirection: 'row', alignItems: 'flex-start' },
  stepCol: { flex: 1, alignItems: 'center', position: 'relative' },
  stepCircle: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  stepCircleActive: { backgroundColor: colors.brandOrange },
  stepNum: { fontSize: 10, fontWeight: '800', color: colors.textMuted },
  stepNumActive: { color: '#FFFFFF' },
  stepLabel: { fontSize: 9, fontWeight: '700', color: colors.textMuted, marginTop: 6, textAlign: 'center' },
  stepLabelActive: { color: colors.textPrimary },
  stepLine: { position: 'absolute', top: 11, left: '62%', width: '76%', height: 2, backgroundColor: colors.borderLight, zIndex: 1 },
  stepLineDone: { backgroundColor: colors.brandOrange },
  chatButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.brandOrange, borderRadius: radius.lg, paddingVertical: 14 },
  chatLabel: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  photoHint: { fontSize: 11, color: colors.textMuted },
  msgRow: { borderRadius: radius.md, padding: 10, maxWidth: '82%', marginBottom: 4 },
  msgRowMine: { backgroundColor: colors.brandOrangeSoft, alignSelf: 'flex-end' },
  msgRowTheirs: { backgroundColor: colors.surfaceMuted, alignSelf: 'flex-start' },
  msgText: { fontSize: 13, color: colors.textPrimary },
});
