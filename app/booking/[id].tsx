import { Image, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, Alert, Linking } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { ServiceTimeline } from '@/components/ServiceTimeline';
import { QuoteReview } from '@/components/QuoteReview';
import { BookingTrackingMap } from '@/components/BookingTrackingMap';
import { ConfirmReasonModal } from '@/components/ConfirmReasonModal';
import { useServiceRequest, useQuotes, useMessages, useVehicles, useGarage } from '@/hooks/queries';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { addressesApi, reviewsApi, serviceRequestsApi } from '@/api/endpoints';
import { STATUS_LABELS } from '@/constants/services';
import { formatDateTime, formatMoney, formatVehicleLabel } from '@/utils/formatters';
import { isValidCoordinatePair, type LatLng } from '@/utils/geo';
import { newIdempotencyKey } from '@/utils/idempotency';
import { colors, radius, cardShadow } from '@/theme';

export default function BookingDetail() {
  const params = useLocalSearchParams<{ id?: string }>();
  const requestId = typeof params.id === 'string' ? params.id : '';

  const { data: request, isLoading } = useServiceRequest(requestId);
  const { data: quotes } = useQuotes(requestId);
  const { data: messages } = useMessages(requestId);
  const { data: vehicles } = useVehicles();
  const { data: garageData } = useGarage(request?.garageId);
  const { data: addresses } = useQuery({ queryKey: ['addresses'], queryFn: addressesApi.list, enabled: !!request?.addressId });
  const isTerminal = request?.status === 'COMPLETED' || request?.status === 'CANCELLED';
  const { data: trackingLogs } = useQuery({
    queryKey: ['service-requests', requestId, 'tracking-logs'],
    queryFn: () => serviceRequestsApi.trackingLogs(requestId),
    enabled: !!requestId,
    refetchInterval: isTerminal ? false : 5000,
  });

  const qc = useQueryClient();
  const [rejectVisible, setRejectVisible] = useState(false);
  const [cancelVisible, setCancelVisible] = useState(false);
  const [proposeVisible, setProposeVisible] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewDone, setReviewDone] = useState(false);
  const idemKeys = useRef<Record<string, string>>({});
  const idemKey = (action: string) => {
    if (!idemKeys.current[action]) idemKeys.current[action] = newIdempotencyKey();
    return idemKeys.current[action];
  };

  const invalidateBooking = () => {
    void qc.invalidateQueries({ queryKey: ['service-requests', requestId] });
    void qc.invalidateQueries({ queryKey: ['service-requests', requestId, 'quotes'] });
    void qc.invalidateQueries({ queryKey: ['service-requests', requestId, 'tracking-logs'] });
    void qc.invalidateQueries({ queryKey: ['service-requests'] });
  };

  const actionError = (title: string) => (err: unknown) =>
    Alert.alert(title, (err as Error)?.message ?? 'Please try again.');

  const approveMutation = useMutation({
    mutationFn: () => serviceRequestsApi.approveQuote(requestId, idemKey('approve')),
    onSuccess: invalidateBooking,
    onError: actionError('Could not approve quote'),
  });
  const rejectMutation = useMutation({
    mutationFn: (reason: string) => serviceRequestsApi.rejectQuote(requestId, reason || undefined, idemKey('reject')),
    onSuccess: () => {
      setRejectVisible(false);
      invalidateBooking();
    },
    onError: actionError('Could not reject quote'),
  });
  const proposeMutation = useMutation({
    mutationFn: (notes: string) => serviceRequestsApi.proposeQuote(requestId, { notes }),
    onSuccess: () => {
      setProposeVisible(false);
      invalidateBooking();
    },
    onError: actionError('Could not send your request'),
  });
  const cancelMutation = useMutation({
    mutationFn: (reason: string) => serviceRequestsApi.cancel(requestId, reason || undefined),
    onSuccess: () => {
      setCancelVisible(false);
      invalidateBooking();
    },
    onError: actionError('Could not cancel booking'),
  });
  const reviewMutation = useMutation({
    mutationFn: () => reviewsApi.create({ serviceRequestId: requestId, rating: reviewRating, comment: reviewComment.trim() || undefined }),
    onSuccess: () => {
      setReviewDone(true);
      if (request?.garageId) {
        void qc.invalidateQueries({ queryKey: ['reviews', request.garageId] });
        void qc.invalidateQueries({ queryKey: ['garages', request.garageId] });
      }
    },
    onError: actionError('Could not submit review'),
  });

  const vehicle = useMemo(() => vehicles?.find((v) => v.id === request?.vehicleId), [vehicles, request?.vehicleId]);
  const garage = garageData?.garage;
  const customerAddress = useMemo(
    () => (request?.addressId ? addresses?.find((a) => a.id === request.addressId) : undefined),
    [addresses, request],
  );
  const customerLocation: LatLng | null = useMemo(() => {
    const a = customerAddress;
    if (!a || a.latitude == null || a.longitude == null) return null;
    return isValidCoordinatePair(a.latitude, a.longitude) ? { latitude: Number(a.latitude), longitude: Number(a.longitude) } : null;
  }, [customerAddress]);
  const garageLocation: LatLng | null = useMemo(() => {
    if (!garage || garage.latitude == null || garage.longitude == null) return null;
    return isValidCoordinatePair(garage.latitude, garage.longitude) ? { latitude: garage.latitude, longitude: garage.longitude } : null;
  }, [garage]);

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
  const busyAction: 'approve' | 'reject' | 'propose' | null = approveMutation.isPending
    ? 'approve'
    : rejectMutation.isPending
      ? 'reject'
      : proposeMutation.isPending
        ? 'propose'
        : null;

  const onCall = () => {
    const phone = garage?.phone;
    if (!phone) {
      Alert.alert('No phone available', 'This garage has not shared a phone number yet. Use chat instead.');
      return;
    }
    void Linking.openURL(`tel:${phone}`).catch(() => Alert.alert('Could not place call', 'Please try again from your phone app.'));
  };

  const onNavigate = () => {
    let query: string | null = null;
    if (garageLocation) {
      query = `${garageLocation.latitude},${garageLocation.longitude}`;
    } else if (garage?.address) {
      query = encodeURIComponent([garage.address, garage.city].filter(Boolean).join(' '));
    }
    if (!query) {
      Alert.alert('Location unavailable', 'This garage has not pinned its location yet.');
      return;
    }
    void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${query}`).catch(() => undefined);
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

        {garageLocation || customerLocation ? (
          <BookingTrackingMap
            customerLocation={customerLocation}
            garageLocation={garageLocation}
            customerLabel="Pickup / home"
            garageLabel={garage?.name ?? 'Garage'}
            statusLabel={STATUS_LABELS[request.status] ?? request.status}
            onNavigate={onNavigate}
          />
        ) : null}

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
          <TouchableOpacity style={[styles.actionBtn, styles.actionNav]} onPress={onNavigate} accessibilityLabel="Navigate to garage">
            <Ionicons name="navigate-outline" size={16} color={colors.navy} />
            <Text style={styles.actionText}>Navigate</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Service Timeline</Text>
          <ServiceTimeline status={request.status} createdAt={request.createdAt} trackingLogs={trackingLogs} />
        </View>

        {quote && isPendingOrQuoted ? (
          <QuoteReview
            quote={quote}
            request={request}
            busyAction={busyAction}
            onApprove={() => approveMutation.mutate()}
            onReject={() => setRejectVisible(true)}
            onNegotiate={() => setProposeVisible(true)}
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
            <View style={styles.photoRow}>
              {request.issueImages.map((uri, i) => (
                <Image key={`${uri}-${i}`} source={{ uri }} style={styles.photoThumb} resizeMode="cover" accessibilityLabel={`Damage photo ${i + 1}`} />
              ))}
            </View>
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

        {canChat ? (
          <TouchableOpacity style={styles.cancelBtn} onPress={() => setCancelVisible(true)} accessibilityRole="button">
            <Text style={styles.cancelBtnText}>Cancel booking</Text>
          </TouchableOpacity>
        ) : null}

        {isDone ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Rate your service</Text>
            {reviewDone ? (
              <Text style={styles.reviewThanks}>Thanks! Your review was submitted.</Text>
            ) : (
              <>
                <View style={styles.starRow}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <TouchableOpacity key={star} onPress={() => setReviewRating(star)} accessibilityLabel={`Rate ${star}`} accessibilityRole="button">
                      <Ionicons name={star <= reviewRating ? 'star' : 'star-outline'} size={28} color={colors.amber} />
                    </TouchableOpacity>
                  ))}
                </View>
                <TextInput
                  style={styles.reviewInput}
                  value={reviewComment}
                  onChangeText={setReviewComment}
                  placeholder="How was the service? (optional)"
                  placeholderTextColor={colors.textMuted}
                  multiline
                  accessibilityLabel="Review comment"
                />
                <TouchableOpacity
                  style={[styles.reviewSubmitBtn, reviewMutation.isPending && styles.buttonDisabled]}
                  onPress={() => reviewMutation.mutate()}
                  disabled={reviewMutation.isPending}
                  accessibilityRole="button"
                >
                  <Text style={styles.reviewSubmitText}>{reviewMutation.isPending ? 'Submitting…' : 'Submit review'}</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        ) : null}
      </ScrollView>

      <ConfirmReasonModal
        visible={rejectVisible}
        title="Reject this quote?"
        message="The booking will be cancelled and the garage will be notified."
        confirmLabel="Reject quote"
        cancelLabel="Keep quote"
        requireReason={false}
        danger
        loading={rejectMutation.isPending}
        onCancel={() => setRejectVisible(false)}
        onConfirm={(reason) => rejectMutation.mutate(reason)}
      />
      <ConfirmReasonModal
        visible={proposeVisible}
        title="Request changes"
        message="Describe what you would like changed — the garage will revise the quote (or reply in chat)."
        confirmLabel="Send request"
        cancelLabel="Not now"
        requireReason
        loading={proposeMutation.isPending}
        onCancel={() => setProposeVisible(false)}
        onConfirm={(notes) => proposeMutation.mutate(notes)}
      />
      <ConfirmReasonModal
        visible={cancelVisible}
        title="Cancel this booking?"
        message="The garage will be notified. You can tell them why (optional)."
        confirmLabel="Cancel booking"
        cancelLabel="Keep booking"
        requireReason={false}
        danger
        loading={cancelMutation.isPending}
        onCancel={() => setCancelVisible(false)}
        onConfirm={(reason) => cancelMutation.mutate(reason)}
      />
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
  actionNav: { backgroundColor: colors.surface },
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
  photoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photoThumb: { width: 72, height: 72, borderRadius: 10, backgroundColor: colors.surfaceMuted },
  cancelBtn: { alignItems: 'center', paddingVertical: 12 },
  cancelBtnText: { color: colors.danger, fontSize: 14, fontWeight: '700' },
  starRow: { flexDirection: 'row', gap: 6 },
  reviewInput: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: colors.textPrimary, backgroundColor: colors.inputBackground, minHeight: 64, textAlignVertical: 'top' },
  reviewSubmitBtn: { backgroundColor: colors.brandOrange, borderRadius: radius.md, paddingVertical: 12, alignItems: 'center' },
  reviewSubmitText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  reviewThanks: { fontSize: 13, color: colors.success },
  buttonDisabled: { opacity: 0.55 },
  msgRow: { borderRadius: radius.md, padding: 10, maxWidth: '82%', marginBottom: 4 },
  msgRowMine: { backgroundColor: colors.brandOrangeSoft, alignSelf: 'flex-end' },
  msgRowTheirs: { backgroundColor: colors.surfaceMuted, alignSelf: 'flex-start' },
  msgText: { fontSize: 13, color: colors.textPrimary },
});
