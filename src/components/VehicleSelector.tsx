import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useState } from 'react';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { formatVehicleLabel } from '@/utils/formatters';
import type { Vehicle } from '@/types';
import { colors, radius } from '@/theme';

interface VehicleSelectorProps {
  vehicles: Vehicle[];
  selectedId?: string;
  onSelect: (vehicleId: string | undefined) => void;
  /** Called when user taps "+ Add new vehicle". Defaults to navigating to vehicles tab. */
  onAddNew?: () => void;
}

export function VehicleSelector({ vehicles, selectedId, onSelect, onAddNew }: VehicleSelectorProps) {
  const [open, setOpen] = useState(false);
  const selected = vehicles.find((v) => v.id === selectedId);

  return (
    <View style={styles.container}>
      <TouchableOpacity style={styles.button} onPress={() => setOpen(true)} activeOpacity={0.85} accessibilityLabel="Select vehicle">
        <Ionicons name="car-outline" size={16} color={colors.brandOrange} />
        <Text style={styles.buttonText} numberOfLines={1}>
          {selected ? formatVehicleLabel(selected) : 'Select vehicle'}
        </Text>
        <Ionicons name="chevron-down" size={14} color={colors.textMuted} />
      </TouchableOpacity>
      {open ? (
        <View style={styles.modalContainer}>
          <TouchableOpacity style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel="Close vehicle selector" />
          <View style={styles.modal}>
            <View style={styles.handle} />
            <Text style={styles.modalTitle}>Switch Vehicle</Text>
            {vehicles.length === 0 ? (
              <Text style={styles.empty}>No vehicles yet. Add one first.</Text>
            ) : (
              vehicles.map((vehicle) => {
                const active = selected?.id === vehicle.id;
                return (
                  <TouchableOpacity
                    key={vehicle.id}
                    style={[styles.option, active && styles.optionSelected]}
                    onPress={() => {
                      onSelect(vehicle.id);
                      setOpen(false);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                  >
                    <View style={[styles.optionIcon, active && styles.optionIconActive]}>
                      <Ionicons name="car-outline" size={18} color={active ? '#FFFFFF' : colors.textSecondary} />
                    </View>
                    <View style={styles.flex}>
                      <Text style={styles.optionText}>{formatVehicleLabel(vehicle)}</Text>
                      {vehicle.licensePlate ? <Text style={styles.plate}>{vehicle.licensePlate}</Text> : null}
                    </View>
                    {active ? <Ionicons name="checkmark-circle" size={18} color={colors.brandOrange} /> : null}
                  </TouchableOpacity>
                );
              })
            )}
            <TouchableOpacity
              style={styles.addOption}
              onPress={() => {
                setOpen(false);
                if (onAddNew) onAddNew();
                else router.push('/(tabs)/vehicles');
              }}
            >
              <Text style={styles.addText}>+ Add new vehicle</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.closeButton} onPress={() => setOpen(false)}>
              <Text style={styles.closeText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginVertical: 4 },
  flex: { flex: 1 },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 13,
    backgroundColor: colors.surface,
  },
  buttonText: { color: colors.textPrimary, fontSize: 14, fontWeight: '600', flex: 1 },
  modalContainer: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'flex-end' },
  backdrop: { flex: 1 },
  modal: { backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 34 },
  handle: { width: 40, height: 4, borderRadius: 999, backgroundColor: colors.border, alignSelf: 'center', marginBottom: 16 },
  modalTitle: { fontSize: 16, fontWeight: '800', color: colors.textPrimary, marginBottom: 12 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, borderWidth: 2, borderColor: colors.borderLight, marginBottom: 8 },
  optionSelected: { borderColor: colors.brandOrange, backgroundColor: '#FFF8F4' },
  optionIcon: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  optionIconActive: { backgroundColor: colors.brandOrange },
  optionText: { fontSize: 14, fontWeight: '700', color: colors.textPrimary },
  plate: { fontSize: 11, color: colors.textSecondary, marginTop: 1 },
  addOption: { paddingVertical: 12, alignItems: 'center' },
  addText: { color: colors.brandOrangeDark, fontSize: 14, fontWeight: '700' },
  closeButton: { alignSelf: 'center', marginTop: 4, paddingVertical: 8, paddingHorizontal: 20 },
  closeText: { color: colors.textSecondary, fontSize: 15 },
  empty: { color: colors.textSecondary, fontSize: 14, textAlign: 'center', paddingVertical: 12 },
});
