import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useMemo } from 'react';

import { ServiceTimeline } from '@/components/ServiceTimeline';
import { QuoteReview } from '@/components/QuoteReview';
import { useServiceRequest, useQuotes, useMessages, useVehicles } from '@/hooks/queries';
import { STATUS_LABELS } from '@/constants/services';
import { formatDateTime, formatVehicleLabel } from '@/utils/formatters';
import { Ionicons } from '@expo/vector-icons';

export default function BookingDetail() {
  const params = useLocalSearchParams<{ id?: string }>();
  const requestId = typeof params.id === 'string' ? params.id : '';

  const { data: request, isLoading } = useServiceRequest(requestId);
  const { data: quotes } = useQuotes(requestId);
  const { data: messages } = useMessages(requestId);
  const { data: vehicles } = useVehicles();

  const vehicle = useMemo(() => vehicles?.find((v) => v.id === request?.vehicleId), [vehicles, request?.vehicleId]);

  if (isLoading) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Service Status</Text>
        <Text style={styles.loading}>Loading…</Text>
      </View>
    );
  }

  if (!request) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Service Status</Text>
        <Text style={styles.loading}>Service request not found.</Text>
        <TouchableOpacity style={styles.back} onPress={() => router.back()}>
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const quote = quotes?.[0];
  const isPendingOrQuoted = request.status === 'PENDING' || request.status === 'QUOTED';
  const canChat = request.status !== 'COMPLETED' && request.status !== 'CANCELLED';

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.back} onPress={() => router.back()}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Service Status</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.garageName}>{request.garageName}</Text>
        {vehicle ? <Text style={styles.vehicle}>Vehicle: {formatVehicleLabel(vehicle)}</Text> : null}
        <View style={styles.statusRow}>
          <Text style={styles.statusLabel}>{STATUS_LABELS[request.status]}</Text>
        </View>
        {request.scheduleDate ? <Text style={styles.schedule}>Scheduled: {formatDateTime(request.scheduleDate)}</Text> : null}
        {request.servicePackage ? <Text style={styles.package}>{request.servicePackage}</Text> : null}
      </View>

      <ServiceTimeline status={request.status} createdAt={request.createdAt} />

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
          <Ionicons name="chatbox-ellipses-outline" color="#FFFFFF" size={20} />
          <Text style={styles.chatLabel}>Chat with Mechanic</Text>
        </TouchableOpacity>
      ) : null}

      {request.issueImages?.length ? (
        <View style={styles.photoSection}>
          <Text style={styles.sectionTitle}>Damage photos</Text>
          {request.issueImages.map((uri, i) => (
            <Text key={i} style={styles.photoHint}>{uri.slice(0, 80)}…</Text>
          ))}
        </View>
      ) : null}

      {messages?.length ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Messages</Text>
          {messages.map((m) => (
            <View key={m.id} style={[styles.msgRow, m.senderRole === 'CUSTOMER' ? styles.msgRowMine : styles.msgRowTheirs]}>
              <Text style={styles.msgText}>{m.content}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, gap: 10 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { fontSize: 22, fontWeight: '700', color: '#111827' },
  back: { paddingVertical: 4 },
  backText: { color: '#2563EB', fontSize: 14 },
  loading: { color: '#6B7280', fontSize: 14 },
  card: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 14, padding: 14, gap: 6 },
  garageName: { fontSize: 16, fontWeight: '700', color: '#111827' },
  vehicle: { fontSize: 13, color: '#6B7280' },
  statusRow: { flexDirection: 'row' },
  statusLabel: { fontSize: 15, fontWeight: '700', color: '#2563EB' },
  schedule: { fontSize: 12, color: '#6B7280' },
  package: { fontSize: 12, color: '#9CA3AF' },
  chatButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#2563EB', borderRadius: 12, paddingVertical: 12 },
  chatLabel: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  photoSection: { gap: 4 },
  photoHint: { fontSize: 11, color: '#9CA3AF' },
  section: { gap: 8 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#374151' },
  msgRow: { backgroundColor: '#EFF6FF', borderRadius: 10, padding: 10, alignSelf: 'flex-start', maxWidth: '80%', marginBottom: 4 },
  msgRowMine: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5E7EB', alignSelf: 'flex-end' },
  msgRowTheirs: { backgroundColor: '#F3F4F6', alignSelf: 'flex-start' },
  msgText: { fontSize: 14, color: '#111827' },
});
