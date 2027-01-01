import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRef, useState } from 'react';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { Button } from '@/components/Button';
import { ErrorText } from '@/components/ErrorText';
import { useBookingStore } from '@/store/booking.store';
import { useVehicles } from '@/hooks/queries';
import { serviceRequestsApi, uploadsApi, addressesApi } from '@/api/endpoints';
import { createBookingSubmitter, fulfillmentRequiresCustomerAddress, type BookingDraft } from '@/utils/booking';
import { uploadPendingPhotos } from '@/utils/upload';
import { formatDateTime, formatVehicleLabel } from '@/utils/formatters';
import { validateSchedule } from '@/utils/schedule';
import { findKnownPrice } from '@/utils/booking-price';
import { SERVICE_REQUESTS_QUERY_KEY } from '@/hooks/service-request-keys';
import { newIdempotencyKey } from '@/utils/idempotency';

export default function RequestReview() {
  const queryClient = useQueryClient();
  const draft = useBookingStore();
  const { data: vehicles } = useVehicles();
  const { data: addresses } = useQuery({ queryKey: ['addresses'], queryFn: addressesApi.list });

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  // One idempotency key for this review session: retries after a network
  // failure reuse it, so the server never creates a duplicate request.
  const createIdemKey = useRef(newIdempotencyKey());

  const garage = draft.garage;
  const vehicle = vehicles?.find((v) => v.id === draft.vehicleId);
  const requiresAddress = fulfillmentRequiresCustomerAddress(garage?.fulfillmentType ?? draft.fulfillmentType);
  const address = addresses?.find((a) => a.id === draft.addressId);
  const knownPrice = findKnownPrice(garage, draft.serviceType, draft.servicePackage);
  const scheduleCheck = validateSchedule(draft.scheduleDate ?? undefined, { requireFuture: false });

  const bookingDraft: BookingDraft = {
    garageId: garage?.id,
    vehicleId: draft.vehicleId,
    serviceType: draft.serviceType,
    servicePackage: draft.servicePackage,
    issueDescription: draft.issueDescription,
    notes: draft.notes,
    issueImages: draft.issueImages,
    scheduleDate: scheduleCheck.valid ? scheduleCheck.iso ?? draft.scheduleDate : draft.scheduleDate,
    addressId: draft.addressId,
  };

  const submit = async () => {
    if (submitting) return; // prevent duplicate submissions
    setSubmitting(true);
    setSubmitError(null);

    const submitter = createBookingSubmitter(
      {
        idempotencyKey: createIdemKey.current,
        createRequest: (payload, idempotencyKey) => serviceRequestsApi.create(payload, idempotencyKey),
        uploadPhotos: async (d) => {
          // Upload pending photos; failure surfaces as recoverable error; draft retained.
          const uploaded = await uploadPendingPhotos(uploadsApi, garage?.id ?? 'unknown', draft.pendingPhotos, 'issue-images');
          return [...d.issueImages, ...uploaded];
        },
      },
      { fulfillmentType: garage?.fulfillmentType ?? draft.fulfillmentType },
    );

    const result = await submitter(bookingDraft);
    if (!result.ok) {
      setSubmitting(false);
      setSubmitError(result.error); // draft retained in store; user can fix + retry
      return;
    }

    // Confirm history: invalidate service requests so it appears in Bookings.
    await queryClient.invalidateQueries({ queryKey: SERVICE_REQUESTS_QUERY_KEY });
    draft.setRequest(undefined);
    const requestId = result.requestId;
    draft.reset();
    router.replace({ pathname: '/booking/[id]', params: { id: requestId } });
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Text style={styles.title}>Review your request</Text>
        <Text style={styles.notice}>
          Submitting creates a request awaiting garage response. No booking is confirmed until the garage accepts and sends a quote.
        </Text>

        <Section title="Garage">
          <Text style={styles.bold}>{garage?.name ?? 'Garage'}</Text>
          {garage?.fulfillmentType === 'GARAGE_DROPOFF' || !garage?.fulfillmentType ? (
            <Row icon="location-outline" text={`Drop-off at garage: ${garage?.address ?? 'address unavailable'}`} />
          ) : null}
          {requiresAddress ? <Row icon="home-outline" text={`Mobile service at: ${address ? `${address.addressLine1}, ${address.city}` : 'no address selected'}`} /> : null}
        </Section>

        <Section title="Service">
          <Text style={styles.bold}>{draft.serviceType === 'PACKAGE' ? (draft.servicePackage ?? 'No package selected') : 'Custom diagnostic'}</Text>
          {draft.serviceType === 'CUSTOM_DIAGNOSTIC' ? <Text style={styles.text}>{draft.issueDescription}</Text> : null}
          {knownPrice ? <Text style={styles.price}>Known starting price: {knownPrice}</Text> : <Text style={styles.caveat}>Price to be confirmed by the garage (quote).</Text>}
        </Section>

        <Section title="Vehicle">
          <Text style={styles.bold}>{vehicle ? formatVehicleLabel(vehicle) : 'No vehicle selected'}</Text>
          {vehicle?.licensePlate ? <Text style={styles.text}>Plate: {vehicle.licensePlate}</Text> : null}
        </Section>

        {requiresAddress ? (
          <Section title="Service address">
            <Text style={styles.text}>{address ? `${address.addressLine1}, ${address.city}` : 'No address selected'}</Text>
          </Section>
        ) : null}

        <Section title="Schedule">
          <Text style={styles.text}>{draft.scheduleDate ? formatDateTime(draft.scheduleDate) : 'No preferred time; garage will suggest'}</Text>
        </Section>

        <Section title="Notes">
          <Text style={styles.text}>{draft.notes?.trim() ? draft.notes : 'No notes'}</Text>
        </Section>

        <Section title={`Photos (${draft.pendingPhotos.length + draft.issueImages.length})`}>
          <View style={styles.photoRow}>
            {draft.pendingPhotos.map((p, i) => <Image key={i} source={{ uri: p.uri }} style={styles.thumb} />)}
            {draft.issueImages.map((u, i) => <Image key={`u${i}`} source={{ uri: u }} style={styles.thumb} />)}
            {draft.pendingPhotos.length + draft.issueImages.length === 0 ? <Text style={styles.text}>No photos attached.</Text> : null}
          </View>
        </Section>

        {submitError ? <ErrorText text={submitError} /> : null}

        <View style={styles.footer}>
          <Button title={submitting ? 'Submitting…' : 'Submit request'} loading={submitting} disabled={submitting} onPress={submit} />
          {submitting ? <ActivityIndicator style={styles.spinner} color="#FF5722" /> : null}
          <Button title="Back to edit" variant="outline" disabled={submitting} onPress={() => router.back()} style={styles.backBtn} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function Row({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={styles.row}>
      <Ionicons name={icon} size={14} color="#6B7280" />
      <Text style={styles.rowText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F8FAFC' },
  container: { flex: 1 },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  title: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  notice: { fontSize: 12, lineHeight: 17, color: '#92400E', backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#FDE68A', padding: 12, borderRadius: 12 },
  section: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#F1F5F9', borderRadius: 16, padding: 16, gap: 6 },
  sectionTitle: { fontSize: 11, fontWeight: '800', color: '#94A3B8', textTransform: 'uppercase', letterSpacing: 0.5 },
  bold: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  text: { fontSize: 13, color: '#334155' },
  price: { fontSize: 13, fontWeight: '800', color: '#059669' },
  caveat: { fontSize: 12, color: '#92400E' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowText: { fontSize: 12, color: '#64748B', flex: 1 },
  photoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  thumb: { width: 70, height: 70, borderRadius: 12, backgroundColor: '#F1F5F9' },
  footer: { gap: 8, marginTop: 8 },
  backBtn: {},
  spinner: { marginTop: 4 },
});
