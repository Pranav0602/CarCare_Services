import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BottomSheet } from './BottomSheet';
import { formatVehicleLabel } from '@/utils/formatters';
import type { Vehicle } from '@/types';
import { colors, radius } from '@/theme';

interface VehicleSwitcherSheetProps {
  visible: boolean;
  vehicles: Vehicle[];
  activeVehicleId?: string | null;
  onClose: () => void;
  onSelect: (vehicleId: string) => void;
  onAddNew: () => void;
}

/** Prototype "Switch Vehicle" bottom sheet. */
export function VehicleSwitcherSheet({ visible, vehicles, activeVehicleId, onClose, onSelect, onAddNew }: VehicleSwitcherSheetProps) {
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Switch Vehicle</Text>
          <TouchableOpacity onPress={onAddNew} accessibilityLabel="Add new vehicle">
            <Text style={styles.addNew}>+ Add New</Text>
          </TouchableOpacity>
        </View>
        {vehicles.length === 0 ? (
          <Text style={styles.empty}>No vehicles yet. Add one to get started.</Text>
        ) : (
          vehicles.map((vehicle) => {
            const active = vehicle.id === activeVehicleId;
            return (
              <TouchableOpacity
                key={vehicle.id}
                style={[styles.card, active && styles.cardActive]}
                onPress={() => {
                  onSelect(vehicle.id);
                  onClose();
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <View style={[styles.iconBox, active && styles.iconBoxActive]}>
                  <Ionicons name="car-outline" size={20} color={active ? '#FFFFFF' : colors.textSecondary} />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.name}>{formatVehicleLabel(vehicle)}</Text>
                  <Text style={styles.meta}>
                    {[vehicle.fuelType, vehicle.licensePlate].filter(Boolean).join(' • ') || 'Vehicle'}
                  </Text>
                </View>
                {active ? <Ionicons name="checkmark-circle" size={20} color={colors.brandOrange} /> : null}
              </TouchableOpacity>
            );
          })
        )}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  container: { gap: 10 },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  title: { fontSize: 16, fontWeight: '800', color: colors.textPrimary },
  addNew: { fontSize: 12, fontWeight: '700', color: colors.brandOrangeDark },
  empty: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', paddingVertical: 16 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.borderLight,
    backgroundColor: colors.surface,
  },
  cardActive: { borderColor: colors.brandOrange, backgroundColor: '#FFF8F4' },
  iconBox: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  iconBoxActive: { backgroundColor: colors.brandOrange },
  name: { fontSize: 14, fontWeight: '700', color: colors.textPrimary },
  meta: { fontSize: 11, color: colors.textSecondary, marginTop: 1 },
});
