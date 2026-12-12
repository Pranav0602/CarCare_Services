import { StyleSheet, Text, TextInput, View, Switch, ScrollView } from 'react-native';
import { useState } from 'react';

import { Button } from './Button';
import { addressesApi } from '@/api/endpoints';
import { validateAddressInput, type AddressFieldErrors } from '@/utils/address';
import type { CreateAddressInput } from '@/types';

interface AddressFormProps {
  defaults?: Partial<CreateAddressInput>;
  submitLabel?: string;
  isPending?: boolean;
  /** Provided when editing an existing address (calls update instead of create). */
  addressId?: string;
  onSubmit: (data: CreateAddressInput) => void | Promise<void>;
  onCancel?: () => void;
}

function FieldError({ error }: { error?: string }) {
  return error ? <Text style={styles.fieldError}>{error}</Text> : null;
}

export function AddressForm({ defaults, submitLabel, isPending, addressId, onSubmit, onCancel }: AddressFormProps) {
  const [label, setLabel] = useState(defaults?.label ?? '');
  const [recipientName, setRecipientName] = useState(defaults?.recipientName ?? '');
  const [phone, setPhone] = useState(defaults?.phone ?? '');
  const [addressLine1, setAddressLine1] = useState(defaults?.addressLine1 ?? '');
  const [addressLine2, setAddressLine2] = useState(defaults?.addressLine2 ?? '');
  const [city, setCity] = useState(defaults?.city ?? '');
  const [region, setRegion] = useState(defaults?.region ?? '');
  const [postalCode, setPostalCode] = useState(defaults?.postalCode ?? '');
  const [country, setCountry] = useState(defaults?.country ?? 'US');
  const [deliveryInstructions, setDeliveryInstructions] = useState(defaults?.deliveryInstructions ?? '');
  const [isDefault, setIsDefault] = useState(defaults?.isDefault ?? false);
  const [errors, setErrors] = useState<AddressFieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const pending = isPending || saving;

  const submit = async () => {
    setServerError(null);
    const input: CreateAddressInput = {
      label: label.trim() || undefined,
      recipientName: recipientName.trim() || undefined,
      phone: phone.trim() || undefined,
      addressLine1: addressLine1.trim(),
      addressLine2: addressLine2.trim() || undefined,
      city: city.trim(),
      region: region.trim() || undefined,
      postalCode: postalCode.trim() || undefined,
      country: country.trim() || 'US',
      deliveryInstructions: deliveryInstructions.trim() || undefined,
      isDefault,
    };
    const v = validateAddressInput(input);
    setErrors(v.errors);
    if (!v.valid) return; // preserve entered data
    setSaving(true);
    try {
      await onSubmit(input);
    } catch (err) {
      setServerError((err as Error)?.message || 'Could not save address. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <TextInput style={styles.input} placeholder="Label (Home, Work…)" value={label} onChangeText={setLabel} accessibilityLabel="Address label" maxLength={100} />
      <TextInput style={styles.input} placeholder="Address line 1 *" value={addressLine1} onChangeText={setAddressLine1} accessibilityLabel="Address line 1" maxLength={255} />
      <FieldError error={errors.addressLine1} />
      <TextInput style={styles.input} placeholder="Address line 2" value={addressLine2} onChangeText={setAddressLine2} accessibilityLabel="Address line 2" maxLength={255} />
      <TextInput style={[styles.input, errors.city && styles.inputError]} placeholder="City *" value={city} onChangeText={setCity} accessibilityLabel="City" maxLength={100} />
      <FieldError error={errors.city} />
      <View style={styles.row}>
        <TextInput style={[styles.input, styles.flex]} placeholder="Region / State" value={region} onChangeText={setRegion} accessibilityLabel="Region or state" maxLength={100} />
        <TextInput style={[styles.input, styles.flex]} placeholder="Postal code" value={postalCode} onChangeText={setPostalCode} accessibilityLabel="Postal code" maxLength={20} />
      </View>
      <TextInput style={styles.input} placeholder="Country" value={country} onChangeText={setCountry} accessibilityLabel="Country" maxLength={100} />
      <TextInput style={styles.input} placeholder="Recipient name" value={recipientName} onChangeText={setRecipientName} accessibilityLabel="Recipient name" maxLength={255} />
      <TextInput style={styles.input} placeholder="Contact phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" accessibilityLabel="Contact phone" maxLength={20} />
      <TextInput style={styles.input} placeholder="Delivery instructions (optional)" value={deliveryInstructions} onChangeText={setDeliveryInstructions} multiline accessibilityLabel="Delivery instructions" maxLength={1000} />
      <View style={styles.defaultRow}>
        <Text style={styles.defaultLabel}>Set as default address</Text>
        <Switch value={isDefault} onValueChange={setIsDefault} />
      </View>
      {serverError ? <Text style={styles.serverError}>{serverError}</Text> : null}
      <Button title={submitLabel ?? 'Save address'} loading={pending} disabled={pending} onPress={submit} style={styles.button} />
      {onCancel ? <Button title="Cancel" variant="outline" disabled={pending} onPress={onCancel} style={styles.button} /> : null}
    </ScrollView>
  );
}

/** Convenience: an AddressForm that persists via the addresses API. */
export function PersistedAddressForm(props: Omit<AddressFormProps, 'onSubmit'> & { onSaved?: () => void | Promise<void> }) {
  return (
    <AddressForm
      {...props}
      onSubmit={async (data) => {
        if (props.addressId) await addressesApi.update(props.addressId, data);
        else await addressesApi.create(data);
        await props.onSaved?.();
      }}
    />
  );
}

const styles = StyleSheet.create({
  container: { gap: 8, paddingBottom: 16 },
  input: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: '#111827' },
  inputError: { borderColor: '#DC2626' },
  fieldError: { color: '#DC2626', fontSize: 12, marginTop: -4 },
  serverError: { color: '#DC2626', fontSize: 13 },
  row: { flexDirection: 'row', gap: 8 },
  flex: { flex: 1 },
  defaultRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8 },
  defaultLabel: { fontSize: 14, color: '#374151' },
  button: { marginTop: 4 },
});
