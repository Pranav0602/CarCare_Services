import { StyleSheet, Text, TextInput, View, Switch, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';

import { Button } from './Button';
import { LocationPicker } from './LocationPicker';
import { addressesApi, geoApi } from '@/api/endpoints';
import { validateAddressInput, type AddressFieldErrors } from '@/utils/address';
import { geoResultAddressLine, isValidCoordinatePair, type LatLng } from '@/utils/geo';
import type { CreateAddressInput } from '@/types';
import { colors, radius } from '@/theme';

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

function FieldLabel({ children, optional }: { children: string; optional?: boolean }) {
  return (
    <View style={styles.labelRow}>
      <Text style={styles.label}>{children}</Text>
      {optional ? <Text style={styles.optional}>Optional</Text> : null}
    </View>
  );
}

const LABEL_OPTIONS = [
  { name: 'Home', icon: 'home-outline' as const },
  { name: 'Office', icon: 'briefcase-outline' as const },
  { name: 'Other', icon: 'location-outline' as const },
];

export function AddressForm({ defaults, submitLabel, isPending, addressId, onSubmit, onCancel }: AddressFormProps) {
  const [label, setLabel] = useState(defaults?.label ?? '');
  const [recipientName, setRecipientName] = useState(defaults?.recipientName ?? '');
  const [phone, setPhone] = useState(defaults?.phone ?? '');
  const [addressLine1, setAddressLine1] = useState(defaults?.addressLine1 ?? '');
  const [addressLine2, setAddressLine2] = useState(defaults?.addressLine2 ?? '');
  const [city, setCity] = useState(defaults?.city ?? '');
  const [region, setRegion] = useState(defaults?.region ?? '');
  const [postalCode, setPostalCode] = useState(defaults?.postalCode ?? '');
  const [country, setCountry] = useState(defaults?.country ?? 'IN');
  const [deliveryInstructions, setDeliveryInstructions] = useState(defaults?.deliveryInstructions ?? '');
  const [isDefault, setIsDefault] = useState(defaults?.isDefault ?? false);
  const [errors, setErrors] = useState<AddressFieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationHint, setLocationHint] = useState<string | null>(null);
  const [coords, setCoords] = useState<LatLng | null>(
    defaults?.latitude != null && defaults?.longitude != null && isValidCoordinatePair(defaults.latitude, defaults.longitude)
      ? { latitude: Number(defaults.latitude), longitude: Number(defaults.longitude) }
      : null,
  );
  const [pickerOpen, setPickerOpen] = useState(false);

  const pending = isPending || saving;

  const handleUseCurrentLocation = async () => {
    setLocating(true);
    setLocationHint(null);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        setLocationHint('Location permission denied. Pick a place on the map or enter your address manually below.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const fix = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      if (!isValidCoordinatePair(fix.latitude, fix.longitude)) {
        setLocationHint('Could not read this location. Pick a place on the map instead.');
        return;
      }
      // Persist the fix — saved addresses need coordinates for mobile-service
      // radius checks and job navigation.
      setCoords(fix);

      // Reverse-geocode: server proxy first, on-device (native) fallback.
      let line = '';
      let cityName = '';
      let regionName = '';
      let postal = '';
      try {
        const results = await geoApi.reverse(fix.latitude, fix.longitude);
        const first = results?.[0];
        if (first) {
          line = geoResultAddressLine(first);
          cityName = first.city ?? '';
          regionName = first.region ?? '';
          postal = first.postalCode ?? '';
        }
      } catch {
        /* fall through to on-device */
      }
      if (!line) {
        try {
          const places = await Location.reverseGeocodeAsync(fix);
          const place = places?.[0];
          if (place) {
            line = [place.name, place.street].filter(Boolean).join(', ');
            cityName = place.city ?? '';
            regionName = place.region ?? '';
            postal = place.postalCode ?? '';
          }
        } catch {
          /* coordinates are saved even without a readable address */
        }
      }
      if (line) setAddressLine1(line);
      if (cityName) setCity(cityName);
      if (regionName) setRegion(regionName);
      if (postal) setPostalCode(postal);
      setLocationHint(
        cityName ? `Location saved: ${[cityName, postal].filter(Boolean).join(' ')}` : 'Location saved below.',
      );
    } catch {
      setLocationHint('Location unavailable. Pick a place on the map or enter your address manually.');
    } finally {
      setLocating(false);
    }
  };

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
      country: country.trim() || 'IN',
      deliveryInstructions: deliveryInstructions.trim() || undefined,
      isDefault,
      ...(coords ? { latitude: coords.latitude, longitude: coords.longitude } : {}),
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

  const inputStyle = (hasError?: string) => [styles.input, hasError ? styles.inputError : null];

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <TouchableOpacity style={styles.locationBtn} onPress={() => void handleUseCurrentLocation()} disabled={locating} activeOpacity={0.9} accessibilityRole="button">
        <View style={styles.locationLeft}>
          <View style={styles.locationIcon}>
            {locating ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Ionicons name="locate-outline" size={16} color="#FFFFFF" />}
          </View>
          <View>
            <Text style={styles.locationTitle}>Use Current Location</Text>
            <Text style={styles.locationSub}>{locating ? 'Finding you…' : 'Auto-fill from GPS'}</Text>
          </View>
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.brandBlue} />
      </TouchableOpacity>
      {locationHint ? <Text style={styles.locationHint}>{locationHint}</Text> : null}
      <TouchableOpacity onPress={() => setPickerOpen(true)} activeOpacity={0.9} accessibilityRole="button" style={styles.pickOnMapBtn}>
        <Ionicons name="map-outline" size={15} color={colors.brandOrange} />
        <Text style={styles.pickOnMapText}>{coords ? 'Change pin on map' : 'Pick address on map instead'}</Text>
      </TouchableOpacity>

      <View>
        <FieldLabel>Save Address As</FieldLabel>
        <View style={styles.labelPills}>
          {LABEL_OPTIONS.map((opt) => {
            const active = label === opt.name;
            return (
              <TouchableOpacity
                key={opt.name}
                style={[styles.labelPill, active && styles.labelPillActive]}
                onPress={() => setLabel(opt.name)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Ionicons name={opt.icon} size={14} color={active ? '#FFFFFF' : colors.textSecondary} />
                <Text style={[styles.labelPillText, active && styles.labelPillTextActive]}>{opt.name}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View>
        <FieldLabel>Address Line 1 *</FieldLabel>
        <TextInput style={inputStyle(errors.addressLine1)} placeholder="Flat / House No., Street" placeholderTextColor={colors.textMuted} value={addressLine1} onChangeText={setAddressLine1} accessibilityLabel="Address line 1" maxLength={255} />
        <FieldError error={errors.addressLine1} />
      </View>

      <View>
        <FieldLabel optional>Building / Society</FieldLabel>
        <TextInput style={styles.input} placeholder="e.g. Green Park" placeholderTextColor={colors.textMuted} value={addressLine2} onChangeText={setAddressLine2} accessibilityLabel="Address line 2" maxLength={255} />
      </View>

      <View style={styles.row}>
        <View style={styles.flex}>
          <FieldLabel>City *</FieldLabel>
          <TextInput style={inputStyle(errors.city)} placeholder="Pune" placeholderTextColor={colors.textMuted} value={city} onChangeText={setCity} accessibilityLabel="City" maxLength={100} />
          <FieldError error={errors.city} />
        </View>
        <View style={styles.flex}>
          <FieldLabel optional>Pincode</FieldLabel>
          <TextInput style={styles.input} placeholder="411038" placeholderTextColor={colors.textMuted} value={postalCode} onChangeText={setPostalCode} accessibilityLabel="Postal code" maxLength={20} keyboardType="number-pad" />
        </View>
      </View>

      <View style={styles.row}>
        <View style={styles.flex}>
          <FieldLabel optional>Region / State</FieldLabel>
          <TextInput style={styles.input} placeholder="Maharashtra" placeholderTextColor={colors.textMuted} value={region} onChangeText={setRegion} accessibilityLabel="Region or state" maxLength={100} />
        </View>
        <View style={styles.flex}>
          <FieldLabel>Country</FieldLabel>
          <TextInput style={styles.input} value={country} onChangeText={setCountry} accessibilityLabel="Country" maxLength={100} />
        </View>
      </View>

      <View>
        <FieldLabel optional>Label</FieldLabel>
        <TextInput style={styles.input} placeholder="Home, Work…" placeholderTextColor={colors.textMuted} value={label} onChangeText={setLabel} accessibilityLabel="Address label" maxLength={100} />
      </View>

      <View>
        <FieldLabel optional>Recipient Name</FieldLabel>
        <TextInput style={styles.input} placeholder="Who receives the service" placeholderTextColor={colors.textMuted} value={recipientName} onChangeText={setRecipientName} accessibilityLabel="Recipient name" maxLength={255} />
      </View>

      <View>
        <FieldLabel optional>Contact Phone</FieldLabel>
        <TextInput style={styles.input} placeholder="+91 98765 43210" placeholderTextColor={colors.textMuted} value={phone} onChangeText={setPhone} keyboardType="phone-pad" accessibilityLabel="Contact phone" maxLength={20} />
      </View>

      <View>
        <FieldLabel optional>Delivery Instructions</FieldLabel>
        <TextInput style={styles.input} placeholder="Landmark, gate code, etc." placeholderTextColor={colors.textMuted} value={deliveryInstructions} onChangeText={setDeliveryInstructions} accessibilityLabel="Delivery instructions" maxLength={1000} />
      </View>

      <View style={styles.defaultRow}>
        <Text style={styles.defaultLabel}>Set as default address</Text>
        <Switch value={isDefault} onValueChange={setIsDefault} trackColor={{ true: colors.brandOrange }} />
      </View>
      {serverError ? <Text style={styles.serverError}>{serverError}</Text> : null}
      <Button title={submitLabel ?? 'Save address'} loading={pending} disabled={pending} onPress={submit} style={styles.button} />
      {onCancel ? <Button title="Cancel" variant="outline" disabled={pending} onPress={onCancel} style={styles.button} /> : null}
      <LocationPicker
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        initial={coords}
        title="Service address location"
        confirmLabel="Confirm Address Location"
        onConfirm={(picked) => {
          setCoords({ latitude: picked.latitude, longitude: picked.longitude });
          if (picked.address) setAddressLine1(picked.address);
          if (picked.city) setCity(picked.city);
          setLocationHint('Pin saved. You can still edit the text fields above.');
          setPickerOpen(false);
        }}
      />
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
  container: { gap: 14, paddingBottom: 16 },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  label: { fontSize: 12, fontWeight: '700', color: '#334155' },
  optional: { fontSize: 10, fontWeight: '500', color: colors.textMuted },
  locationBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.brandBlueSoft,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: radius.lg,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  locationLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  locationIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.brandBlue, alignItems: 'center', justifyContent: 'center' },
  locationTitle: { fontSize: 12, fontWeight: '800', color: '#1E3A8A' },
  locationSub: { fontSize: 11, color: colors.brandBlue },
  locationHint: { fontSize: 11, color: colors.textSecondary },
  pickOnMapBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  pickOnMapText: { fontSize: 12, fontWeight: '700', color: colors.brandOrange },
  labelPills: { flexDirection: 'row', gap: 8 },
  labelPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  labelPillActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  labelPillText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  labelPillTextActive: { color: '#FFFFFF' },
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
  inputError: { borderColor: colors.danger },
  fieldError: { color: colors.danger, fontSize: 12, marginTop: 4 },
  serverError: { color: colors.danger, fontSize: 13 },
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  defaultRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8 },
  defaultLabel: { fontSize: 13, fontWeight: '600', color: '#334155' },
  button: { marginTop: 4 },
});
