import { ScrollView, StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';

import { VehicleForm } from '@/components/VehicleForm';
import { createVehicleAndRefresh } from '@/hooks/vehicle-mutations';
import { vehiclesApi } from '@/api/endpoints';
import { useBookingStore } from '@/store/booking.store';

/**
 * Add-and-return route used from booking. Keeps the booking draft in the
 * Zustand store intact; on success selects the new vehicle and returns.
 */
export default function RequestAddVehicle() {
  const queryClient = useQueryClient();
  const setVehicleId = useBookingStore((s) => s.setVehicleId);

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>Add vehicle</Text>
        <Text style={styles.subtitle}>We&apos;ll return you to your booking with this vehicle selected. Your draft is kept.</Text>
        <VehicleForm
          submitLabel="Add vehicle & return"
          onSubmit={async (data) => {
            const created = await createVehicleAndRefresh(queryClient, vehiclesApi, data);
            setVehicleId(created.id);
            if (router.canGoBack()) router.back();
            else router.replace('/request/new');
          }}
          onCancel={() => (router.canGoBack() ? router.back() : router.replace('/request/new'))}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { padding: 16, paddingBottom: 32 },
  title: { fontSize: 22, fontWeight: '700', color: '#111827', marginBottom: 8 },
  subtitle: { fontSize: 13, color: '#6B7280', marginBottom: 16 },
});
