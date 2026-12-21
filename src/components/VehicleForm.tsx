import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Button } from './Button';
import { FUEL_TYPES, validateVehicleInput, type VehicleFieldErrors, type VehicleInput } from '@/utils/vehicle';
import { BIKE_BRANDS, CAR_BRANDS } from '@/constants/prototype';
import { colors, radius } from '@/theme';

export type VehicleFormData = {
  make: string;
  model: string;
  year: number;
  licensePlate?: string;
  fuelType?: string;
  vin?: string;
  mileage?: number;
};

interface VehicleFormProps {
  initial?: Partial<VehicleInput>;
  /** Called with normalized data when valid. If it throws, the error is shown and data is preserved. */
  onSubmit: (data: VehicleFormData) => void | Promise<void>;
  isPending?: boolean;
  submitLabel?: string;
  /** Optional cancel. */
  onCancel?: () => void;
}

function FieldError({ error }: { error?: string }) {
  return error ? <Text style={styles.fieldError}>{error}</Text> : null;
}

function FieldLabel({ children, optional }: { children: string; optional?: boolean }) {
  return (
    <View style={styles.labelRow}>
      <Text style={styles.label}>{children}</Text>
      {optional ? <Text style={styles.optional}>Optional</Text> : null}
    </View>
  );
}

export function VehicleForm({ initial, onSubmit, isPending, submitLabel, onCancel }: VehicleFormProps) {
  const [vehicleType, setVehicleType] = useState<'Car' | 'Bike'>('Car');
  const [make, setMake] = useState(initial?.make?.toString() ?? '');
  const [model, setModel] = useState(initial?.model?.toString() ?? '');
  const [year, setYear] = useState(initial?.year != null ? String(initial.year) : '');
  const [licensePlate, setLicensePlate] = useState(initial?.licensePlate?.toString() ?? '');
  const [fuelType, setFuelType] = useState(initial?.fuelType?.toString() ?? '');
  const [vin, setVin] = useState(initial?.vin?.toString() ?? '');
  const [mileage, setMileage] = useState(initial?.mileage != null ? String(initial.mileage) : '');
  const [errors, setErrors] = useState<VehicleFieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);

  const brands = vehicleType === 'Car' ? CAR_BRANDS : BIKE_BRANDS;

  const submit = async () => {
    setServerError(null);
    const result = validateVehicleInput({ make, model, year, licensePlate, fuelType, vin, mileage });
    setErrors(result.errors);
    if (!result.valid || !result.normalized) return; // preserve entered data; nothing cleared
    try {
      await onSubmit(result.normalized);
    } catch (err) {
      setServerError((err as Error)?.message || 'Could not save vehicle. Please try again.');
    }
  };

  return (
    <View style={styles.container}>
      <View>
        <FieldLabel>Vehicle Type</FieldLabel>
        <View style={styles.typeToggle}>
          {(['Car', 'Bike'] as const).map((t) => {
            const active = vehicleType === t;
            return (
              <TouchableOpacity
                key={t}
                style={[styles.typeBtn, active && styles.typeBtnActive]}
                onPress={() => setVehicleType(t)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Ionicons name={t === 'Car' ? 'car-outline' : 'bicycle-outline'} size={16} color={active ? colors.brandOrange : colors.textMuted} />
                <Text style={[styles.typeBtnText, active && styles.typeBtnTextActive]}>{t}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View>
        <FieldLabel>Select Brand</FieldLabel>
        <View style={styles.brandGrid}>
          {brands.map((b) => {
            const active = make === b.name;
            return (
              <TouchableOpacity
                key={b.name}
                style={[styles.brandCard, active && styles.brandCardActive]}
                onPress={() => setMake(b.name)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={b.name}
              >
                <View style={[styles.brandCircle, { backgroundColor: b.color }]}>
                  <Text style={styles.brandShort}>{b.short}</Text>
                </View>
                <Text style={styles.brandName} numberOfLines={1}>
                  {b.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <FieldError error={errors.make} />
      </View>

      <View>
        <FieldLabel>Make *</FieldLabel>
        <TextInput
          style={[styles.input, errors.make && styles.inputError]}
          placeholder="e.g. Tata, Hyundai"
          placeholderTextColor={colors.textMuted}
          value={make}
          onChangeText={setMake}
          accessibilityLabel="Vehicle make"
          maxLength={100}
        />
      </View>

      <View style={styles.row}>
        <View style={styles.flex2}>
          <FieldLabel>Model Name *</FieldLabel>
          <TextInput
            style={[styles.input, errors.model && styles.inputError]}
            placeholder={vehicleType === 'Car' ? 'e.g. Nexon, Swift, Creta' : 'e.g. Classic 350, Activa'}
            placeholderTextColor={colors.textMuted}
            value={model}
            onChangeText={setModel}
            accessibilityLabel="Vehicle model"
            maxLength={100}
          />
          <FieldError error={errors.model} />
        </View>
        <View style={styles.flex1}>
          <FieldLabel>Year *</FieldLabel>
          <TextInput
            style={[styles.input, errors.year && styles.inputError]}
            placeholder="2023"
            placeholderTextColor={colors.textMuted}
            value={year}
            onChangeText={setYear}
            keyboardType="number-pad"
            accessibilityLabel="Vehicle year"
            maxLength={4}
          />
          <FieldError error={errors.year} />
        </View>
      </View>

      <View>
        <FieldLabel>Fuel Type</FieldLabel>
        <View style={styles.chipWrap}>
          {FUEL_TYPES.map((f) => {
            const active = fuelType === f;
            return (
              <TouchableOpacity
                key={f}
                style={[styles.fuelChip, active && styles.fuelChipActive]}
                onPress={() => setFuelType(active ? '' : f)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.fuelChipText, active && styles.fuelChipTextActive]}>{f}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <FieldError error={errors.fuelType} />
      </View>

      <View>
        <FieldLabel optional>Registration Number</FieldLabel>
        <TextInput
          style={[styles.input, styles.inputBold, errors.licensePlate && styles.inputError]}
          placeholder="MH 12 XX 1234"
          placeholderTextColor={colors.textMuted}
          value={licensePlate}
          onChangeText={(t) => setLicensePlate(t.toUpperCase())}
          autoCapitalize="characters"
          accessibilityLabel="License plate"
          maxLength={20}
        />
        <FieldError error={errors.licensePlate} />
      </View>

      <View style={styles.row}>
        <View style={styles.flex1}>
          <FieldLabel optional>VIN</FieldLabel>
          <TextInput
            style={[styles.input, errors.vin && styles.inputError]}
            placeholder="11-17 chars"
            placeholderTextColor={colors.textMuted}
            value={vin}
            onChangeText={setVin}
            accessibilityLabel="Vehicle identification number"
            maxLength={17}
          />
          <FieldError error={errors.vin} />
        </View>
        <View style={styles.flex1}>
          <FieldLabel optional>Mileage (km)</FieldLabel>
          <TextInput
            style={[styles.input, errors.mileage && styles.inputError]}
            placeholder="e.g. 45000"
            placeholderTextColor={colors.textMuted}
            value={mileage}
            onChangeText={setMileage}
            keyboardType="number-pad"
            accessibilityLabel="Mileage in kilometers"
          />
          <FieldError error={errors.mileage} />
        </View>
      </View>

      {serverError ? <Text style={styles.serverError}>{serverError}</Text> : null}

      <Button title={submitLabel ?? 'Save Vehicle'} loading={isPending} disabled={isPending} onPress={submit} style={styles.button} />
      {onCancel ? <Button title="Cancel" variant="outline" disabled={isPending} onPress={onCancel} style={styles.button} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 16 },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  label: { fontSize: 12, fontWeight: '700', color: '#334155' },
  optional: { fontSize: 10, fontWeight: '500', color: colors.textMuted },
  typeToggle: { flexDirection: 'row', gap: 10, backgroundColor: colors.surfaceMuted, borderRadius: radius.lg, padding: 4 },
  typeBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 10, borderRadius: radius.md },
  typeBtnActive: { backgroundColor: colors.surface, shadowColor: '#0F172A', shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  typeBtnText: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  typeBtnTextActive: { color: colors.textPrimary },
  brandGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  brandCard: {
    width: '31%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: radius.lg,
    borderWidth: 2,
    borderColor: colors.borderLight,
    backgroundColor: colors.surface,
    marginBottom: 8,
  },
  brandCardActive: { borderColor: colors.brandOrange, backgroundColor: '#FFF8F4' },
  brandCircle: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  brandShort: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  brandName: { fontSize: 11, fontWeight: '700', color: '#1E293B', textAlign: 'center' },
  row: { flexDirection: 'row', gap: 10 },
  flex1: { flex: 1 },
  flex2: { flex: 2 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 13,
    fontWeight: '500',
    color: colors.textPrimary,
    backgroundColor: colors.inputBackground,
  },
  inputBold: { fontWeight: '700', textTransform: 'uppercase' },
  inputError: { borderColor: colors.danger },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fuelChip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  fuelChipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  fuelChipText: { fontSize: 12, fontWeight: '600', color: '#475569' },
  fuelChipTextActive: { color: '#FFFFFF' },
  fieldError: { color: colors.danger, fontSize: 12, marginTop: 4 },
  serverError: { color: colors.danger, fontSize: 13 },
  button: { marginTop: 4 },
});
