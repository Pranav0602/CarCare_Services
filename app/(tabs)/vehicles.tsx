import { StyleSheet, Text, TouchableOpacity, View, FlatList, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { VehicleForm } from '@/components/VehicleForm';
import { useVehicles } from '@/hooks/queries';
import { createVehicleAndRefresh } from '@/hooks/vehicle-mutations';
import { vehiclesApi } from '@/api/endpoints';
import { formatVehicleLabel } from '@/utils/formatters';
import { useActiveVehicleStore } from '@/store/active-vehicle.store';
import { colors, radius, cardShadow } from '@/theme';

export default function VehiclesScreen() {
  const { data: vehicles, isLoading, refetch } = useVehicles();
  const queryClient = useQueryClient();
  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const activeVehicleId = useActiveVehicleStore((s) => s.activeVehicleId);
  const setActiveVehicleId = useActiveVehicleStore((s) => s.setActiveVehicleId);

  // Keep the Home switcher in sync with the first vehicle until user picks one.
  useEffect(() => {
    if (!activeVehicleId && vehicles?.[0]) setActiveVehicleId(vehicles[0].id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vehicles?.[0]?.id]);

  const renderItem = (vehicle: NonNullable<typeof vehicles>[number]) => {
    const active = vehicle.id === activeVehicleId;
    return (
      <TouchableOpacity
        style={[styles.card, active && styles.cardActive]}
        onPress={() => setActiveVehicleId(vehicle.id)}
        activeOpacity={0.9}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        accessibilityLabel={`${formatVehicleLabel(vehicle)}${active ? ', active vehicle' : ''}`}
      >
        <View style={styles.cardRow}>
          <View style={[styles.iconBox, active && styles.iconBoxActive]}>
            <Ionicons name="car-outline" size={22} color={active ? '#FFFFFF' : colors.textSecondary} />
          </View>
          <View style={styles.flex}>
            <View style={styles.topRow}>
              <Text style={styles.name} numberOfLines={1}>
                {formatVehicleLabel(vehicle)}
              </Text>
              {active ? <Text style={styles.activeBadge}>Active</Text> : null}
            </View>
            <Text style={styles.meta}>
              {[vehicle.fuelType, vehicle.year, vehicle.licensePlate].filter(Boolean).join(' • ') || 'Vehicle'}
            </Text>
            {vehicle.vin ? <Text style={styles.vin}>VIN: {vehicle.vin}</Text> : null}
            {vehicle.mileage ? <Text style={styles.mileage}>{vehicle.mileage.toLocaleString()} km</Text> : null}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>My Garage</Text>
          <TouchableOpacity style={styles.addBtn} onPress={() => setAddOpen(true)} accessibilityLabel="Add a vehicle" activeOpacity={0.9}>
            <Ionicons name="add" size={14} color={colors.brandOrangeDark} />
            <Text style={styles.addBtnText}>Add</Text>
          </TouchableOpacity>
        </View>
        <FlatList
          data={vehicles ?? []}
          renderItem={({ item }) => <View style={styles.wrap}>{renderItem(item)}</View>}
          keyExtractor={(v) => v.id}
          contentContainerStyle={styles.list}
          onRefresh={refetch}
          refreshing={isLoading}
          ListEmptyComponent={isLoading ? undefined : <Text style={styles.empty}>No vehicles added yet.</Text>}
        />
        {isLoading ? <Text style={styles.loading}>Loading…</Text> : null}

        {addOpen ? (
          <View style={styles.modalContainer}>
            <TouchableOpacity style={styles.backdrop} onPress={() => setAddOpen(false)} accessibilityLabel="Close add vehicle" />
            <View style={styles.modal}>
              <View style={styles.handle} />
              <Text style={styles.modalTitle}>Add Vehicle</Text>
              <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <VehicleForm
                submitLabel="Save Vehicle"
                isPending={saving}
                onSubmit={async (data) => {
                  setSaving(true);
                  try {
                    const created = await createVehicleAndRefresh(queryClient, vehiclesApi, data);
                    setActiveVehicleId(created.id);
                    setAddOpen(false);
                  } finally {
                    setSaving(false);
                  }
                }}
                onCancel={() => setAddOpen(false)}
              />
              </ScrollView>
            </View>
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: { flex: 1 },
  flex: { flex: 1 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 },
  title: { fontSize: 18, fontWeight: '800', color: colors.textPrimary },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: colors.brandOrangeSoft, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 7 },
  addBtnText: { fontSize: 12, fontWeight: '800', color: colors.brandOrangeDark },
  list: { paddingHorizontal: 16, paddingBottom: 24, gap: 12 },
  wrap: {},
  card: { backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, ...cardShadow },
  cardActive: { borderColor: colors.brandOrange },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBox: { width: 44, height: 44, borderRadius: radius.lg, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  iconBoxActive: { backgroundColor: colors.brandOrange },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { fontSize: 14, fontWeight: '800', color: colors.textPrimary, flex: 1 },
  activeBadge: { fontSize: 10, fontWeight: '800', color: colors.brandOrangeDark, backgroundColor: colors.brandOrangeSoft, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  meta: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  vin: { fontSize: 11, color: colors.textMuted, marginTop: 1 },
  mileage: { fontSize: 12, color: colors.textSecondary, marginTop: 1 },
  loading: { color: colors.textSecondary, fontSize: 14, paddingHorizontal: 16 },
  empty: { color: colors.textSecondary, fontSize: 14, textAlign: 'center', padding: 16 },
  modalContainer: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  backdrop: { flex: 1 },
  modal: { backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 28, maxHeight: '88%' },
  handle: { width: 40, height: 4, borderRadius: 999, backgroundColor: colors.border, alignSelf: 'center', marginBottom: 16 },
  modalTitle: { fontSize: 16, fontWeight: '800', color: colors.textPrimary, marginBottom: 12 },
});
