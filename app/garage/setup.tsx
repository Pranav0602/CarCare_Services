import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { garagesApi, garageServicesApi } from '@/api/endpoints';
import { useAuthStore } from '@/store/auth.store';
import { colors, radius, cardShadow } from '@/theme';
import { Button } from '@/components/Button';
import { PhotoPicker, type PickableAsset } from '@/components/PhotoPicker';
import { LocationPreviewCard } from '@/components/LocationPreviewCard';
import type { PickedLocation } from '@/hooks/useLocationPicker';

const STEPS = ['Business', 'Location', 'Services', 'Documents'] as const;

export default function GarageSetup() {
  const loadProfile = useAuthStore((s) => s.loadProfile);
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [picked, setPicked] = useState<PickedLocation | null>(null);
  const [fulfillment, setFulfillment] = useState<'GARAGE_DROPOFF' | 'MOBILE_SERVICE'>('GARAGE_DROPOFF');
  const [hours, setHours] = useState('Mon-Sat 9:00-19:00');
  const [serviceNames, setServiceNames] = useState('');
  const [docs, setDocs] = useState<PickableAsset[]>([]);
  const [licenseUrl, setLicenseUrl] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!name.trim()) { Alert.alert('Garage name required', 'Please enter your business name.'); return; }
    setBusy(true);
    try {
      const garage = await garagesApi.create({
        name: name.trim(), phone: phone.trim() || undefined, description: description.trim() || undefined,
        address: address.trim() || undefined, city: city.trim() || undefined,
        latitude: picked?.latitude, longitude: picked?.longitude,
        fulfillmentType: fulfillment, operatingHours: { note: hours },
        verificationDocs: docs.map((d) => d.uri),
        businessLicenseUrl: licenseUrl.trim() || undefined,
      });
      const names = serviceNames.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 8);
      for (const n of names) {
        await garageServicesApi.create(garage.id, { name: n }).catch(() => undefined);
      }
      await loadProfile();
      router.replace('/garage/pending-approval');
    } catch (err) {
      Alert.alert('Could not submit', (err as Error)?.message ?? 'Please check the details and try again.');
    } finally { setBusy(false); }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => (step > 0 ? setStep(step - 1) : router.back())} style={styles.backBtn} accessibilityLabel="Back"><Ionicons name="arrow-back" size={18} color={colors.textPrimary} /></Pressable>
          <Text style={styles.headerTitle}>Garage Setup & Verification</Text>
        </View>
        <View style={styles.progressWrap}>
          <View style={styles.track}><View style={[styles.fill, { width: `${((step + 1) / STEPS.length) * 100}%` }]} /></View>
          <Text style={styles.stepLabel}>Step {step + 1} of {STEPS.length}: {STEPS[step]}</Text>
        </View>

        {step === 0 ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Business details</Text>
            <Field label="Garage name *" value={name} onChange={setName} placeholder="e.g. Sharma Auto Care" />
            <Field label="Business phone" value={phone} onChange={setPhone} placeholder="+91…" keyboardType="phone-pad" />
            <Field label="Short description" value={description} onChange={setDescription} placeholder="What makes your garage great?" multiline />
          </View>
        ) : null}

        {step === 1 ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Location & fulfillment</Text>
            <Field label="Street address" value={address} onChange={setAddress} placeholder="123 MG Road" />
            <Field label="City" value={city} onChange={setCity} placeholder="City" />
            <LocationPreviewCard
              value={picked}
              onChange={(loc) => {
                setPicked(loc);
                if (loc?.address) setAddress(loc.address);
                if (loc?.city) setCity(loc.city);
              }}
            />
            <Text style={styles.hint}>Pin your garage location so nearby customers can find you. You can skip and add it later in Profile.</Text>
            <Text style={styles.label}>How do you fulfill jobs?</Text>
            <View style={styles.segRow}>
              <Pressable onPress={() => setFulfillment('GARAGE_DROPOFF')} style={[styles.segBtn, fulfillment === 'GARAGE_DROPOFF' && styles.segActive]}><Text style={[styles.segText, fulfillment === 'GARAGE_DROPOFF' && styles.segTextActive]}>Garage drop-off</Text></Pressable>
              <Pressable onPress={() => setFulfillment('MOBILE_SERVICE')} style={[styles.segBtn, fulfillment === 'MOBILE_SERVICE' && styles.segActive]}><Text style={[styles.segText, fulfillment === 'MOBILE_SERVICE' && styles.segTextActive]}>Mobile service</Text></Pressable>
            </View>
            <Field label="Operating hours" value={hours} onChange={setHours} placeholder="Mon-Sat 9:00-19:00" />
          </View>
        ) : null}

        {step === 2 ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Initial services</Text>
            <Field label="Services (comma separated)" value={serviceNames} onChange={setServiceNames} placeholder="General Service, Oil Change, Brake Repair" multiline />
            <Text style={styles.hint}>You can refine prices, durations and availability anytime in the Services tab.</Text>
          </View>
        ) : null}

        {step === 3 ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Verification documents</Text>
            <PhotoPicker assets={docs} onChange={setDocs} label="Business proof photos" max={4} />
            <Field label="Business license URL (optional)" value={licenseUrl} onChange={setLicenseUrl} placeholder="https://…" />
            <Text style={styles.hint}>Our team verifies every garage before it can receive bookings. You will see a pending-approval screen until an admin approves you.</Text>
          </View>
        ) : null}

        <View style={styles.navRow}>
          {step > 0 ? <View style={styles.flex}><Button title="Back" variant="outline" onPress={() => setStep(step - 1)} /></View> : <View style={styles.flex} />}
          {step < STEPS.length - 1 ? (
            <View style={styles.flex}><Button title="Continue" onPress={() => setStep(step + 1)} /></View>
          ) : (
            <View style={styles.flex}><Button title={busy ? 'Submitting…' : 'Submit for verification'} loading={busy} onPress={() => { void submit(); }} /></View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Field({ label, value, onChange, placeholder, keyboardType, multiline }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; keyboardType?: 'phone-pad' | 'decimal-pad'; multiline?: boolean }) {
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <TextInput style={[styles.input, multiline && styles.inputMulti]} value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={colors.textMuted} keyboardType={keyboardType} multiline={multiline} accessibilityLabel={label} />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: { padding: 16, gap: 14, paddingBottom: 36 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', ...cardShadow },
  headerTitle: { fontSize: 18, fontWeight: '800', color: colors.textPrimary, flex: 1 },
  progressWrap: { gap: 6 },
  track: { height: 6, backgroundColor: colors.surfaceMuted, borderRadius: 999, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: colors.brandBlue, borderRadius: 999 },
  stepLabel: { fontSize: 13, fontWeight: '700', color: colors.brandBlue },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, gap: 12, ...cardShadow },
  cardTitle: { fontSize: 16, fontWeight: '800', color: colors.textPrimary },
  label: { fontSize: 12, fontWeight: '700', color: colors.textPrimary, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: colors.textPrimary, backgroundColor: colors.inputBackground },
  inputMulti: { minHeight: 76, textAlignVertical: 'top' },
  hint: { fontSize: 12, color: colors.textSecondary, lineHeight: 17 },
  row: { flexDirection: 'row', gap: 10 },
  segRow: { flexDirection: 'row', gap: 8 },
  segBtn: { flex: 1, alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingVertical: 12 },
  segActive: { borderColor: colors.brandBlue, backgroundColor: colors.brandBlueSoft },
  segText: { fontSize: 13, fontWeight: '700', color: colors.textSecondary },
  segTextActive: { color: colors.brandBlue },
  navRow: { flexDirection: 'row', gap: 10 },
});
