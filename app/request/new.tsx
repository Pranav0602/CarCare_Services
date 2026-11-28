import { StyleSheet, Text, TouchableOpacity, View, ScrollView, TextInput } from 'react-native';
import { useMemo, useState } from 'react';
import { useLocalSearchParams, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { Button } from '@/components/Button';
import { ErrorText } from '@/components/ErrorText';
import { PhotoPicker, PickableAsset } from '@/components/PhotoPicker';
import { VehicleSelector } from '@/components/VehicleSelector';
import { SERVICE_PACKAGES, ServicePackage } from '@/constants/services';
import { useVehicles } from '@/hooks/queries';
import { useBookingStore } from '@/store/booking.store';
import { uploadFilesToUrls } from '@/utils/upload';
import { uploadsApi, garagesApi } from '@/api/endpoints';
import type { Garage } from '@/types';
import { useQuery } from '@tanstack/react-query';

export default function RequestNew() {
  const params = useLocalSearchParams() as Record<string, string | undefined>;
  const garageId = typeof params.garageId === 'string' ? params.garageId : undefined;
  const garageName = typeof params.garageName === 'string' ? params.garageName : undefined;

  const { data: garage } = useGarageFromRoute(garageId);
  const { data: vehicles, isLoading: vehiclesLoading } = useVehicles();
  const draft = useBookingStore();

  const [vehicleId, setVehicleId] = useState<string | undefined>(undefined);
  const [serviceType, setServiceType] = useState<'PACKAGE' | 'CUSTOM_DIAGNOSTIC'>('PACKAGE');
  const [customNotes, setCustomNotes] = useState('');
  const [photoAssets, setPhotoAssets] = useState<PickableAsset[]>([]);
  const [scheduleDate, setScheduleDate] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const vehiclesList = vehicles ?? [];
  const effectiveVehicleId = vehicleId ?? vehiclesList[0]?.id;

  const packages: ServicePackage[] = useMemo(
    () => (garage?.services?.map((gs) => SERVICE_PACKAGES.find((p) => p.name === gs.name) ?? null).filter(Boolean) as ServicePackage[]) ?? SERVICE_PACKAGES,
    [garage],
  );

  const submit = async () => {
    if (!garageId || !effectiveVehicleId || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      // 1. Upload customer-selected damage photos if any.
      let issueImages: string[] | undefined;
      if (photoAssets.length) {
        const urls = await uploadsApi.presigned({ type: 'issue-images', contextId: garageId, count: photoAssets.length });
        issueImages = await uploadFilesToUrls(urls.urls, photoAssets);
      }

      // 2. Create the service request.
      const { serviceRequestsApi } = await import('@/api/endpoints');
      const created = await serviceRequestsApi.create({
        vehicleId: effectiveVehicleId,
        garageId,
        serviceType,
        servicePackage: serviceType === 'PACKAGE' ? (draft.servicePackage ?? packages[0]?.name) : customNotes.slice(0, 100),
        notes: serviceType === 'CUSTOM_DIAGNOSTIC' ? customNotes : undefined,
        issueImages,
        scheduleDate: scheduleDate || undefined,
      });

      router.push({ pathname: '/booking/[id]', params: { id: created.id } } as any);
    } catch (err) {
      setSubmitError((err as Error).message ?? 'Failed to create request');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Book Service</Text>
      <Text style={styles.garageSubtitle}>
        {garage?.name || garageName || 'Garage'} {garage?.address ? `(${garage.address})` : ''}
      </Text>

      <VehicleSelector vehicles={vehiclesList} selectedId={effectiveVehicleId} onSelect={setVehicleId} />
      {vehiclesLoading ? <Text style={styles.hint}>Loading vehicles…</Text> : null}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Service Type</Text>
        <View style={styles.segmented}>
          <Segmented label="Package Service" active={serviceType === 'PACKAGE'} onPress={() => setServiceType('PACKAGE')} />
          <Segmented label="Custom Diagnostic" active={serviceType === 'CUSTOM_DIAGNOSTIC'} onPress={() => setServiceType('CUSTOM_DIAGNOSTIC')} />
        </View>
      </View>

      {serviceType === 'PACKAGE' ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Service Package</Text>
          <View style={styles.packageList}>
            {packages.map((pkg) => (
              <TouchableOpacity
                key={pkg.id}
                style={[styles.packageCard, draft.servicePackage === pkg.name && styles.packageCardActive]}
                onPress={() => draft.setServicePackage(draft.servicePackage === pkg.name ? undefined : pkg.name)}
              >
                <Ionicons name={pkg.icon as any} color="#2563EB" size={22} />
                <Text style={styles.packageName}>{pkg.name}</Text>
                <Text style={styles.packageDesc}>{pkg.description}</Text>
                <Text style={styles.packageTime}>~{pkg.durationMins} min</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      ) : (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Describe the issue</Text>
          <TextInput
            style={styles.notesInput}
            placeholder="Describe symptoms or issues (e.g. engine knocking, brake squeak)…"
            placeholderTextColor="#9CA3AF"
            value={customNotes}
            onChangeText={setCustomNotes}
            multiline
            numberOfLines={4}
          />
        </View>
      )}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Damage Photos</Text>
        <PhotoPicker assets={photoAssets} onChange={setPhotoAssets} />
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Schedule (optional)</Text>
        <TextInput style={styles.dateInput} placeholder="Service date & time" value={scheduleDate} onChangeText={setScheduleDate} placeholderTextColor="#9CA3AF" />
      </View>

      {submitError ? <ErrorText text={submitError} /> : null}

      <View style={styles.footer}>
        <Button
          title={submitting ? 'Creating request…' : `Submit Request`}
          onPress={submit}
          disabled={submitting || !effectiveVehicleId || (serviceType === 'PACKAGE' && !(draft.servicePackage ?? packages[0]?.name))}
        />
      </View>
    </ScrollView>
  );
}

function useGarageFromRoute(garageId?: string) {
  const { data: garageData } = useQuery({
    queryKey: ['garages', garageId, 'route'],
    queryFn: () => (garageId ? garagesApi.getGarage(garageId) : Promise.resolve(undefined)),
    enabled: !!garageId,
    staleTime: 30_000,
  });
  return { data: garageData?.garage as Garage | undefined };
}

function Segmented({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={[styles.segButton, active && styles.segButtonActive]} onPress={onPress}>
      <Text style={[styles.segLabel, active && styles.segLabelActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, gap: 8 },
  title: { fontSize: 22, fontWeight: '700', color: '#111827' },
  garageSubtitle: { fontSize: 13, color: '#6B7280' },
  section: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 14, padding: 14, gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#374151' },
  segmented: { flexDirection: 'row', gap: 8 },
  segButton: { flex: 1, borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  segButtonActive: { backgroundColor: '#2563EB', borderColor: '#2563EB' },
  segLabel: { color: '#6B7280', fontSize: 14 },
  segLabelActive: { color: '#FFFFFF', fontWeight: '600' },
  packageList: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  packageCard: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, padding: 12, gap: 4, minWidth: 150 },
  packageCardActive: { borderColor: '#2563EB', backgroundColor: '#EFF6FF' },
  packageName: { fontSize: 13, fontWeight: '700', color: '#111827' },
  packageDesc: { fontSize: 11, color: '#6B7280', lineHeight: 15 },
  packageTime: { fontSize: 11, color: '#9CA3AF' },
  notesInput: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: '#111827', minHeight: 100, textAlignVertical: 'top' },
  dateInput: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 12, fontSize: 14, color: '#111827' },
  quoteBox: { backgroundColor: '#F5F3FF', borderRadius: 12, padding: 12 },
  quoteTitle: { fontSize: 13, color: '#374151' },
  quoteTotal: { fontSize: 13, fontWeight: '700', color: '#111827' },
  footer: { paddingVertical: 16 },
  hint: { color: '#9CA3AF', fontSize: 13 },
});
