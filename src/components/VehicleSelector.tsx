import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useState } from 'react';
import { router } from 'expo-router';
import { formatVehicleLabel } from '@/utils/formatters';
import type { Vehicle } from '@/types';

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
      <TouchableOpacity style={styles.button} onPress={() => setOpen(true)} activeOpacity={0.8}>
        <Text style={styles.buttonText}>Vehicle: {selected ? formatVehicleLabel(selected) : 'Select vehicle'}</Text>
      </TouchableOpacity>
      {open ? (
        <View style={styles.modalContainer}>
          <View style={styles.modal}>
            <Text style={styles.modalTitle}>Select vehicle</Text>
            {vehicles.length === 0 ? (
              <Text style={styles.empty}>No vehicles yet. Add one first.</Text>
            ) : (
              vehicles.map((vehicle) => (
                <TouchableOpacity
                  key={vehicle.id}
                  style={[styles.option, selected?.id === vehicle.id && styles.optionSelected]}
                  onPress={() => {
                    onSelect(vehicle.id);
                    setOpen(false);
                  }}
                >
                  <Text style={styles.optionText}>{formatVehicleLabel(vehicle)}</Text>
                  {vehicle.licensePlate ? <Text style={styles.plate}>{vehicle.licensePlate}</Text> : null}
                </TouchableOpacity>
              ))
            )}
            <TouchableOpacity
              style={[styles.option, styles.addOption]}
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
          <TouchableOpacity style={styles.backdrop} onPress={() => setOpen(false)} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginVertical: 4 },
  button: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  buttonText: { color: '#374151', fontSize: 15, fontWeight: '500' },
  modalContainer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modal: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 18, paddingBottom: 34, gap: 4 },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#111827', marginBottom: 12 },
  option: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#F3F4F6', gap: 8 },
  optionSelected: { backgroundColor: '#EFF6FF' },
  optionText: { fontSize: 15, color: '#111827', flex: 1 },
  plate: { fontSize: 12, color: '#6B7280', textAlign: 'right' },
  addOption: { borderBottomWidth: 0 },
  addText: { color: '#2563EB', fontSize: 15, fontWeight: '600' },
  closeButton: { alignSelf: 'center', marginTop: 12, paddingVertical: 8, paddingHorizontal: 20 },
  closeText: { color: '#2563EB', fontSize: 15 },
  empty: { color: '#6B7280', fontSize: 14, textAlign: 'center' },
  backdrop: { flex: 1 },
});
