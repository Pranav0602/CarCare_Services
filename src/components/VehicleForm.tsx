import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useState } from 'react';
import { Button } from './Button';
import { FUEL_TYPES, validateVehicleInput, type VehicleFieldErrors, type VehicleInput } from '@/utils/vehicle';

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

export function VehicleForm({ initial, onSubmit, isPending, submitLabel, onCancel }: VehicleFormProps) {
  const [make, setMake] = useState(initial?.make?.toString() ?? '');
  const [model, setModel] = useState(initial?.model?.toString() ?? '');
  const [year, setYear] = useState(initial?.year != null ? String(initial.year) : '');
  const [licensePlate, setLicensePlate] = useState(initial?.licensePlate?.toString() ?? '');
  const [fuelType, setFuelType] = useState(initial?.fuelType?.toString() ?? '');
  const [vin, setVin] = useState(initial?.vin?.toString() ?? '');
  const [mileage, setMileage] = useState(initial?.mileage != null ? String(initial.mileage) : '');
  const [errors, setErrors] = useState<VehicleFieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);

  const submit = async () => {
    setServerError(null);
    const result = validateVehicleInput({ make, model, year, licensePlate, fuelType, vin, mileage });
    setErrors(result.errors);
    if (!result.valid || !result.normalized) return; // preserve entered data; nothing cleared
    try {
      await onSubmit(result.normalized);
    } catch (err) {
      // Server rejected; keep entered data intact and surface actionable message.
      setServerError((err as Error)?.message || 'Could not save vehicle. Please try again.');
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.required}>* required</Text>

      <TextInput
        style={[styles.input, errors.make && styles.inputError]}
        placeholder="Make *"
        value={make}
        onChangeText={setMake}
        accessibilityLabel="Vehicle make"
        maxLength={100}
      />
      <FieldError error={errors.make} />

      <TextInput
        style={[styles.input, errors.model && styles.inputError]}
        placeholder="Model *"
        value={model}
        onChangeText={setModel}
        accessibilityLabel="Vehicle model"
        maxLength={100}
      />
      <FieldError error={errors.model} />

      <TextInput
        style={[styles.input, errors.year && styles.inputError]}
        placeholder="Year * (e.g. 2022)"
        value={year}
        onChangeText={setYear}
        keyboardType="number-pad"
        accessibilityLabel="Vehicle year"
        maxLength={4}
      />
      <FieldError error={errors.year} />

      <TextInput
        style={[styles.input, errors.licensePlate && styles.inputError]}
        placeholder="License Plate"
        value={licensePlate}
        onChangeText={setLicensePlate}
        autoCapitalize="characters"
        accessibilityLabel="License plate"
        maxLength={20}
      />
      <FieldError error={errors.licensePlate} />

      <TextInput
        style={[styles.input, errors.fuelType && styles.inputError]}
        placeholder={`Fuel type (${FUEL_TYPES.slice(0, 4).join(' / ')}…)`}
        value={fuelType}
        onChangeText={setFuelType}
        accessibilityLabel="Fuel type"
        maxLength={20}
      />
      <FieldError error={errors.fuelType} />

      <TextInput
        style={[styles.input, errors.vin && styles.inputError]}
        placeholder="VIN (optional, 11-17 chars)"
        value={vin}
        onChangeText={setVin}
        autoCapitalize="characters"
        accessibilityLabel="Vehicle identification number"
        maxLength={17}
      />
      <FieldError error={errors.vin} />

      <TextInput
        style={[styles.input, errors.mileage && styles.inputError]}
        placeholder="Mileage (km, optional)"
        value={mileage}
        onChangeText={setMileage}
        keyboardType="number-pad"
        accessibilityLabel="Mileage in kilometers"
      />
      <FieldError error={errors.mileage} />

      {serverError ? <Text style={styles.serverError}>{serverError}</Text> : null}

      <Button title={submitLabel ?? 'Save Vehicle'} loading={isPending} disabled={isPending} onPress={submit} style={styles.button} />
      {onCancel ? <Button title="Cancel" variant="outline" disabled={isPending} onPress={onCancel} style={styles.button} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 8 },
  required: { fontSize: 11, color: '#9CA3AF' },
  input: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: '#111827' },
  inputError: { borderColor: '#DC2626' },
  fieldError: { color: '#DC2626', fontSize: 12, marginTop: -4 },
  serverError: { color: '#DC2626', fontSize: 13, marginTop: 4 },
  button: { marginTop: 4 },
});
