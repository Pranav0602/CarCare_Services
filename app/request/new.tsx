import { StyleSheet, Text, TouchableOpacity, View, ScrollView, TextInput, ActivityIndicator, Modal } from 'react-native';
import { useEffect, useMemo, useState } from 'react';
import { useLocalSearchParams, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { Button } from '@/components/Button';
import { ErrorText } from '@/components/ErrorText';
import { PhotoPicker, PickableAsset } from '@/components/PhotoPicker';
import { VehicleSelector } from '@/components/VehicleSelector';
import { VehicleForm } from '@/components/VehicleForm';
import { SchedulePicker } from '@/components/SchedulePicker';
import { SERVICE_PACKAGES, ServicePackage } from '@/constants/services';
import { useVehicles } from '@/hooks/queries';
import { useBookingStore } from '@/store/booking.store';
import { createVehicleAndRefresh } from '@/hooks/vehicle-mutations';
import { garagesApi, vehiclesApi, addressesApi } from '@/api/endpoints';
import { validateSchedule } from '@/utils/schedule';
import { fulfillmentRequiresCustomerAddress, CUSTOM_DIAGNOSTIC_MIN_DESCRIPTION } from '@/utils/booking';
import type { Garage, CustomerAddress } from '@/types';
import type { FulfillmentType } from '@/utils/booking';

export default function RequestNew() {
  const params = useLocalSearchParams() as Record<string, string | undefined>;
  const garageId = typeof params.garageId === 'string' ? params.garageId : undefined;
  const garageName = typeof params.garageName === 'string' ? params.garageName : undefined;

  const queryClient = useQueryClient();
  const { data: garageData, isLoading: garageLoading } = useGarageFromRoute(garageId);
  const { data: vehicles, isLoading: vehiclesLoading } = useVehicles();
  const { data: addresses } = useQuery({ queryKey: ['addresses'], queryFn: addressesApi.list });
  const draft = useBookingStore();

  const [showAddVehicle, setShowAddVehicle] = useState(false);
  const [savingVehicle, setSavingVehicle] = useState(false);
  const [scheduleTouched, setScheduleTouched] = useState(false);

  const garage = garageData ?? draft.garage;
  const fulfillmentType = (garage?.fulfillmentType ?? 'GARAGE_DROPOFF') as FulfillmentType;
  const requiresAddress = fulfillmentRequiresCustomerAddress(fulfillmentType);

  // Keep draft garage in store so it survives navigation (add-and-return, review).
  useEffect(() => {
    if (garage) draft.setGarage(garage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [garage?.id]);
  useEffect(() => {
    draft.setFulfillmentType(fulfillmentType);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fulfillmentType]);

  const vehiclesList = vehicles ?? [];
  // Recovery when no vehicle: never silently pick a nonexistent id.
  const effectiveVehicleId = draft.vehicleId && vehiclesList.some((v) => v.id === draft.vehicleId)
    ? draft.vehicleId
    : vehiclesList[0]?.id;

  useEffect(() => {
    if (effectiveVehicleId && effectiveVehicleId !== draft.vehicleId) draft.setVehicleId(effectiveVehicleId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveVehicleId]);

  const packages: ServicePackage[] = useMemo(() => {
    const fromGarage = garage?.services?.map((gs) => SERVICE_PACKAGES.find((p) => p.name === gs.name)).filter(Boolean) as ServicePackage[] | undefined;
    return fromGarage && fromGarage.length ? fromGarage : SERVICE_PACKAGES;
  }, [garage]);

  const scheduleValidation = validateSchedule(draft.scheduleDate ?? undefined, { requireFuture: false });

  const goReview = () => {
    router.push('/request/review');
  };

  const noVehicle = !vehiclesLoading && vehiclesList.length === 0;
  const packageReady = draft.serviceType === 'PACKAGE'
    ? !!draft.servicePackage
    : (draft.issueDescription ?? '').trim().length >= CUSTOM_DIAGNOSTIC_MIN_DESCRIPTION;
  const addressReady = !requiresAddress || !!draft.addressId;
  const canReview = !!effectiveVehicleId && !!garageId && packageReady && addressReady;

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView style={styles.container} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <Text style={styles.title}>Book Service</Text>

        {/* Garage + applicable location */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Garage</Text>
          {garageLoading ? <ActivityIndicator color="#2563EB" /> : null}
          <Text style={styles.garageName}>{garage?.name || garageName || 'Garage'}</Text>
          {fulfillmentType === 'GARAGE_DROPOFF' ? (
            <View style={styles.addressBox}>
              <Ionicons name="location-outline" size={16} color="#2563EB" />
              <View style={styles.flex}>
                <Text style={styles.addressTitle}>Drop-off at garage</Text>
                <Text style={styles.addressText}>{garage?.address ?? 'Garage address unavailable'}</Text>
              </View>
            </View>
          ) : null}
          {requiresAddress ? (
            <View style={styles.addressBox}>
              <Ionicons name="home-outline" size={16} color="#2563EB" />
              <Text style={styles.addressTitle}>Mobile service at your address</Text>
            </View>
          ) : null}
        </View>

        {/* Vehicle */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Vehicle</Text>
          {noVehicle ? (
            <View style={styles.noVehicleBox}>
              <Text style={styles.noVehicleText}>You don&apos;t have a vehicle yet. Add one to book.</Text>
              <Button title="Add vehicle" onPress={() => setShowAddVehicle(true)} />
            </View>
          ) : (
            <>
              <VehicleSelector vehicles={vehiclesList} selectedId={effectiveVehicleId} onSelect={(id) => draft.setVehicleId(id)} onAddNew={() => setShowAddVehicle(true)} />
              {vehiclesLoading ? <Text style={styles.hint}>Loading vehicles…</Text> : null}
            </>
          )}
        </View>

        {/* Service type + package */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Service Type</Text>
          <View style={styles.segmented}>
            <Segmented label="Package Service" active={draft.serviceType === 'PACKAGE'} onPress={() => draft.setServiceType('PACKAGE')} />
            <Segmented label="Custom Diagnostic" active={draft.serviceType === 'CUSTOM_DIAGNOSTIC'} onPress={() => draft.setServiceType('CUSTOM_DIAGNOSTIC')} />
          </View>
        </View>

        {draft.serviceType === 'PACKAGE' ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Service Package *</Text>
            <View style={styles.packageList}>
              {packages.map((pkg) => (
                <TouchableOpacity
                  key={pkg.id}
                  style={[styles.packageCard, draft.servicePackage === pkg.name && styles.packageCardActive]}
                  onPress={() => draft.setServicePackage(pkg.name)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: draft.servicePackage === pkg.name }}
                >
                  <Ionicons name={pkg.icon as any} color="#2563EB" size={22} />
                  <Text style={styles.packageName}>{pkg.name}</Text>
                  <Text style={styles.packageDesc}>{pkg.description}</Text>
                  <Text style={styles.packageTime}>~{pkg.durationMins} min</Text>
                </TouchableOpacity>
              ))}
            </View>
            {!draft.servicePackage ? <Text style={styles.hint}>Choose a package to continue.</Text> : null}
          </View>
        ) : (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Describe the issue *</Text>
            <TextInput
              style={styles.notesInput}
              placeholder={`Describe symptoms or issues (at least ${CUSTOM_DIAGNOSTIC_MIN_DESCRIPTION} characters)…`}
              placeholderTextColor="#9CA3AF"
              value={draft.issueDescription ?? ''}
              onChangeText={(t) => draft.setIssueDescription(t)}
              multiline
              numberOfLines={4}
              accessibilityLabel="Describe the issue"
            />
            <Text style={styles.hint}>{(draft.issueDescription ?? '').trim().length}/{CUSTOM_DIAGNOSTIC_MIN_DESCRIPTION} characters minimum</Text>
          </View>
        )}

        {/* Notes */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Notes (optional)</Text>
          <TextInput
            style={styles.notesInput}
            placeholder="Anything else the garage should know…"
            placeholderTextColor="#9CA3AF"
            value={draft.notes ?? ''}
            onChangeText={(t) => draft.setNotes(t)}
            multiline
            numberOfLines={3}
            accessibilityLabel="Additional notes"
          />
        </View>

        {/* Photos */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Damage Photos</Text>
          <PhotoPicker
            assets={draft.pendingPhotos.map((p) => ({ uri: p.uri, type: p.type }))}
            onChange={(assets: PickableAsset[]) => draft.setPendingPhotos(assets.map((a) => ({ uri: a.uri, type: a.type })))}
          />
        </View>

        {/* Schedule */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Schedule (optional)</Text>
          <SchedulePicker
            value={draft.scheduleDate}
            onChange={(iso) => { setScheduleTouched(true); draft.setScheduleDate(iso); }}
          />
          {scheduleTouched && draft.scheduleDate && !scheduleValidation.valid ? <ErrorText text={scheduleValidation.error ?? 'Invalid schedule'} /> : null}
        </View>

        {/* Address selection for mobile service */}
        {requiresAddress ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Service address *</Text>
            <AddressPicker addresses={addresses ?? []} selectedId={draft.addressId} onSelect={(id) => draft.setAddressId(id)} />
            {!draft.addressId ? <Text style={styles.hint}>Choose a saved address or add one.</Text> : null}
          </View>
        ) : null}

        <View style={styles.footer}>
          <Button title="Review request" onPress={goReview} disabled={!canReview} />
        </View>
      </ScrollView>

      {/* Inline add vehicle; returns to the same booking draft */}
      <Modal visible={showAddVehicle} animationType="slide" onRequestClose={() => setShowAddVehicle(false)}>
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Add vehicle</Text>
            <TouchableOpacity onPress={() => setShowAddVehicle(false)} accessibilityLabel="Close"><Ionicons name="close" size={24} color="#111827" /></TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={styles.modalContent}>
            <VehicleForm
              submitLabel="Add vehicle & return"
              isPending={savingVehicle}
              onSubmit={async (data) => {
                setSavingVehicle(true);
                try {
                  const created = await createVehicleAndRefresh(queryClient, vehiclesApi, data);
                  draft.setVehicleId(created.id); // select the new vehicle
                  setShowAddVehicle(false); // return to booking, draft intact
                } finally {
                  setSavingVehicle(false);
                }
              }}
            />
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

function AddressPicker({ addresses, selectedId, onSelect }: { addresses: CustomerAddress[]; selectedId?: string; onSelect: (id?: string) => void }) {
  return (
    <View style={styles.addressList}>
      {addresses.map((a) => (
        <TouchableOpacity key={a.id} style={[styles.addressOption, selectedId === a.id && styles.addressOptionActive]} onPress={() => onSelect(a.id)}>
          <Text style={styles.addressOptionLabel}>{a.label}{a.isDefault ? ' (default)' : ''}</Text>
          <Text style={styles.addressOptionText}>{a.addressLine1}, {a.city}</Text>
        </TouchableOpacity>
      ))}
      <TouchableOpacity style={styles.addressOption} onPress={() => router.push('/addresses')}>
        <Text style={styles.addressOptionLabel}>+ Add address</Text>
      </TouchableOpacity>
    </View>
  );
}

function useGarageFromRoute(garageId?: string) {
  const { data } = useQuery({
    queryKey: ['garages', garageId, 'route'],
    queryFn: () => (garageId ? garagesApi.getGarage(garageId) : Promise.resolve(undefined)),
    enabled: !!garageId,
    staleTime: 30_000,
  });
  return { data: data?.garage as Garage | undefined, isLoading: !!garageId && !data };
}

function Segmented({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity style={[styles.segButton, active && styles.segButtonActive]} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: active }}>
      <Text style={[styles.segLabel, active && styles.segLabelActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F9FAFB' },
  container: { flex: 1 },
  content: { padding: 16, gap: 8, paddingBottom: 32 },
  title: { fontSize: 22, fontWeight: '700', color: '#111827' },
  garageName: { fontSize: 16, fontWeight: '700', color: '#111827' },
  section: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 14, padding: 14, gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#374151' },
  addressBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#EFF6FF', borderRadius: 10, padding: 10 },
  addressTitle: { fontSize: 13, fontWeight: '700', color: '#1E40AF' },
  addressText: { fontSize: 12, color: '#374151' },
  flex: { flex: 1 },
  noVehicleBox: { gap: 10, padding: 12, backgroundColor: '#FEF3C7', borderRadius: 10 },
  noVehicleText: { fontSize: 13, color: '#92400E' },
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
  notesInput: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: '#111827', minHeight: 90, textAlignVertical: 'top' },
  addressList: { gap: 8 },
  addressOption: { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 10, padding: 12, gap: 2 },
  addressOptionActive: { borderColor: '#2563EB', backgroundColor: '#EFF6FF' },
  addressOptionLabel: { fontSize: 14, fontWeight: '600', color: '#111827' },
  addressOptionText: { fontSize: 12, color: '#6B7280' },
  footer: { paddingVertical: 16 },
  hint: { color: '#9CA3AF', fontSize: 12 },
  modalSafe: { flex: 1, backgroundColor: '#FFFFFF' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#111827' },
  modalContent: { padding: 16 },
});
