import { StyleSheet, TextInput, View } from 'react-native';
import { useState as useStateText } from 'react';
import { Button } from './Button';

interface VehicleFormProps {
  initial?: Partial<{
    make: string;
    model: string;
    year: number;
    licensePlate: string;
    fuelType: string;
    vin: string;
    mileage: number;
  }>;
  onSubmit: (data: { make?: string; model?: string; year?: number; licensePlate?: string; fuelType?: string; vin?: string; mileage?: number }) => void | Promise<void>;
  isPending?: boolean;
  submitLabel?: string;
}

export function VehicleForm({ initial, onSubmit, isPending, submitLabel }: VehicleFormProps) {
  const [make, setMake] = useStateText(initial?.make ?? '');
  const [model, setModel] = useStateText(initial?.model ?? '');
  const [year, setYear] = useStateText(initial?.year != null ? String(initial.year) : '');
  const [licensePlate, setLicensePlate] = useStateText(initial?.licensePlate ?? '');
  const [fuelType, setFuelType] = useStateText(initial?.fuelType ?? '');
  const [vin, setVin] = useStateText(initial?.vin ?? '');
  const [mileage, setMileage] = useStateText(initial?.mileage != null ? String(initial.mileage) : '');

  const parseNumber = (v: string) => (v.trim() === '' ? undefined : Number(v.trim()));

  const submit = async () => {
    await onSubmit({
      make: make.trim() || undefined,
      model: model.trim() || undefined,
      year: parseNumber(year),
      licensePlate: licensePlate.trim() || undefined,
      fuelType: fuelType.trim() || undefined,
      vin: vin.trim() || undefined,
      mileage: parseNumber(mileage),
    });
  };

  return (
    <View style={styles.container}>
      <TextInput style={styles.input} placeholder="Make" value={make} onChangeText={setMake} />
      <TextInput style={styles.input} placeholder="Model" value={model} onChangeText={setModel} />
      <TextInput style={styles.input} placeholder="Year (e.g. 2022)" value={year} onChangeText={setYear} keyboardType="numeric" />
      <TextInput style={styles.input} placeholder="License Plate" value={licensePlate} onChangeText={setLicensePlate} />
      <TextInput style={styles.input} placeholder="Fuel Type (Petrol / Diesel / EV / Hybrid)" value={fuelType} onChangeText={setFuelType} />
      <TextInput style={styles.input} placeholder="VIN" value={vin} onChangeText={setVin} />
      <TextInput style={styles.input} placeholder="Mileage (km)" value={mileage} onChangeText={setMileage} keyboardType="numeric" />
      <Button title={submitLabel ?? 'Save Vehicle'} loading={isPending} disabled={isPending} onPress={submit} style={styles.button} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 10 },
  input: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: '#111827' },
  button: { marginTop: 4 },
});
