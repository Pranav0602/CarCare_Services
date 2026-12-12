import { StyleSheet, Text, TouchableOpacity, View, FlatList } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { VehicleForm } from '@/components/VehicleForm';
import { useVehicles } from '@/hooks/queries';
import { createVehicleAndRefresh } from '@/hooks/vehicle-mutations';
import { vehiclesApi } from '@/api/endpoints';
import { formatVehicleLabel } from '@/utils/formatters';

export default function VehiclesScreen() {
  const { data: vehicles, isLoading, refetch } = useVehicles();
  const queryClient = useQueryClient();
  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const renderItem = (vehicle: NonNullable<typeof vehicles>[number]) => (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <Text style={styles.name}>{formatVehicleLabel(vehicle)}</Text>
        <View style={styles.badges}>
          {vehicle.licensePlate ? <Text style={styles.plate}>{vehicle.licensePlate}</Text> : null}
          {vehicle.fuelType ? <Text style={styles.fuel}>{vehicle.fuelType}</Text> : null}
        </View>
      </View>
      {vehicle.vin ? <Text style={styles.vin}>VIN: {vehicle.vin}</Text> : null}
      {vehicle.mileage ? <Text style={styles.mileage}>{vehicle.mileage.toLocaleString()} km</Text> : null}
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>My Vehicles</Text>
      </View>
      <FlatList
        data={vehicles ?? []}
        renderItem={({ item }) => <View style={styles.wrap}>{renderItem(item)}</View>}
        keyExtractor={(v) => v.id}
        contentContainerStyle={styles.list}
        onRefresh={refetch}
        refreshing={isLoading}
        ListHeaderComponent={
          <TouchableOpacity style={styles.addCard} onPress={() => setAddOpen(true)} accessibilityLabel="Add a vehicle">
            <Ionicons name="add-circle-outline" color="#2563EB" size={28} />
            <Text style={styles.addText}>Add a vehicle</Text>
          </TouchableOpacity>
        }
        ListEmptyComponent={isLoading ? undefined : <Text style={styles.empty}>No vehicles added yet.</Text>}
      />
      {isLoading ? <Text style={styles.loading}>Loading…</Text> : null}

      {addOpen ? (
        <View style={styles.modalContainer}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>Add Vehicle</Text>
            <VehicleForm
              submitLabel="Save Vehicle"
              isPending={saving}
              onSubmit={async (data) => {
                setSaving(true);
                try {
                  // Refresh cached vehicle data; new vehicle appears immediately.
                  await createVehicleAndRefresh(queryClient, vehiclesApi, data);
                  setAddOpen(false);
                } finally {
                  setSaving(false);
                }
              }}
              onCancel={() => setAddOpen(false)}
            />
          </View>
          <TouchableOpacity style={styles.backdrop} onPress={() => setAddOpen(false)} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 16, paddingTop: 8, marginBottom: 8 },
  title: { fontSize: 22, fontWeight: '700', color: '#111827' },
  list: { paddingHorizontal: 16, paddingBottom: 16, gap: 10 },
  wrap: {},
  card: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 14, padding: 14, gap: 4 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { fontSize: 15, fontWeight: '600', color: '#111827', flex: 1 },
  badges: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  plate: { fontSize: 12, fontWeight: '700', color: '#111827' },
  fuel: { fontSize: 11, color: '#6B7280' },
  vin: { fontSize: 11, color: '#9CA3AF' },
  mileage: { fontSize: 12, color: '#6B7280' },
  addCard: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 14, paddingHorizontal: 14, borderWidth: 2, borderColor: '#2563EB', borderStyle: 'dashed', borderRadius: 12, alignSelf: 'center', width: '100%' },
  addText: { color: '#2563EB', fontSize: 14, fontWeight: '600' },
  loading: { color: '#6B7280', fontSize: 14, paddingHorizontal: 16 },
  empty: { color: '#6B7280', fontSize: 14, textAlign: 'center', padding: 16 },
  modalContainer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modal: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 18, gap: 4 },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#111827', marginBottom: 12 },
  closeButton: { alignSelf: 'center', marginTop: 8, paddingVertical: 8, paddingHorizontal: 20 },
  closeText: { color: '#2563EB', fontSize: 15 },
  backdrop: { flex: 1 },
});
