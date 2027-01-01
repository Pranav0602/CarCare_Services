import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useMyGarages } from '@/hooks/garage-owner-queries';
import { garagesApi, uploadsApi } from '@/api/endpoints';
import { useAuthStore } from '@/store/auth.store';
import { colors, radius, cardShadow } from '@/theme';
import { Button } from '@/components/Button';
import { StatusBadge } from '@/components/StatusBadge';
import { PhotoPicker, type PickableAsset } from '@/components/PhotoPicker';
import { LocationPreviewCard } from '@/components/LocationPreviewCard';
import type { PickedLocation } from '@/hooks/useLocationPicker';
import { uploadPendingPhotos } from '@/utils/upload';

export default function GarageProfile() {
  const { data: myGarages, refetch } = useMyGarages();
  const garage = myGarages?.find((g) => g.verificationStatus === 'APPROVED' || g.isVerified) ?? myGarages?.[0];
  const logout = useAuthStore((s) => s.logout);
  const changePassword = useAuthStore((s) => s.changePassword);
  const qc = useQueryClient();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [picked, setPicked] = useState<PickedLocation | null>(null);
  const [fulfillment, setFulfillment] = useState<'GARAGE_DROPOFF' | 'MOBILE_SERVICE'>('GARAGE_DROPOFF');
  const [accepting, setAccepting] = useState(true);
  const [hoursText, setHoursText] = useState('Mon-Sat 9:00-19:00');
  const [gallery, setGallery] = useState<PickableAsset[]>([]);
  const [cover, setCover] = useState<PickableAsset[]>([]);
  const [saving, setSaving] = useState(false);
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect -- seed the edit form from the loaded garage */
  useEffect(() => {
    if (!garage) return;
    setName(garage.name ?? '');
    setPhone(garage.phone ?? '');
    setAddress(garage.address ?? '');
    setCity(garage.city ?? '');
    setPicked(
      garage.latitude != null && garage.longitude != null
        ? { latitude: garage.latitude, longitude: garage.longitude, address: garage.address ?? '', city: garage.city ?? '', source: 'manual' }
        : null,
    );
    setFulfillment(garage.fulfillmentType === 'MOBILE_SERVICE' ? 'MOBILE_SERVICE' : 'GARAGE_DROPOFF');
    setAccepting(garage.isAcceptingOrders !== false);
  }, [garage?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  /* eslint-enable react-hooks/set-state-in-effect */

  const save = async () => {
    if (!garage) return;
    setSaving(true);
    try {
      let coverUrl = garage.coverImageUrl ?? undefined;
      let galleryUrls = garage.galleryUrls ?? undefined;
      if (cover.length) {
        const uploaded = await uploadPendingPhotos(uploadsApi, garage.id, cover, 'garage-media' as never).catch(() => []);
        if (uploaded[0]) coverUrl = uploaded[0];
      }
      if (gallery.length) {
        const uploaded = await uploadPendingPhotos(uploadsApi, garage.id, gallery, 'garage-media' as never).catch(() => []);
        if (uploaded.length) galleryUrls = [...(galleryUrls ?? []), ...uploaded];
      }
      await garagesApi.update(garage.id, {
        name: name.trim(), phone: phone.trim() || undefined, address: address.trim() || undefined, city: city.trim() || undefined,
        latitude: picked?.latitude, longitude: picked?.longitude,
        fulfillmentType: fulfillment, isAcceptingOrders: accepting,
        operatingHours: { note: hoursText },
        ...(coverUrl ? { coverImageUrl: coverUrl } : {}),
        ...(galleryUrls ? { galleryUrls } : {}),
      });
      void qc.invalidateQueries({ queryKey: ['garage-mine'] });
      void refetch();
      Alert.alert('Saved', 'Garage profile updated.');
    } catch (err) {
      Alert.alert('Could not save', (err as Error)?.message ?? 'Please try again.');
    } finally { setSaving(false); }
  };

  const submitPassword = async () => {
    if (!currentPw || newPw.length < 8) { Alert.alert('Check password', 'Enter your current password and a new password of at least 8 characters.'); return; }
    setPwBusy(true);
    try { await changePassword(currentPw, newPw); setCurrentPw(''); setNewPw(''); Alert.alert('Password updated', 'Your password was changed. Other sessions were signed out.'); }
    catch (err) { Alert.alert('Could not update', (err as Error)?.message ?? 'Please try again.'); }
    finally { setPwBusy(false); }
  };

  if (!garage) {
    return (
      <SafeAreaView style={styles.safe}><View style={styles.center}>
        <Text style={styles.title}>No garage yet</Text>
        <Button title="Set up your garage" onPress={() => router.push('/garage/setup')} style={styles.mt} />
      </View></SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <Text style={styles.eyebrow}>GARAGE PARTNER</Text>
        <Text style={styles.title}>Garage Profile</Text>

        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>{garage.name}</Text>
            <StatusBadge status={garage.verificationStatus ?? (garage.isVerified ? 'APPROVED' : 'PENDING')} />
          </View>
          {garage.rejectionReason ? <Text style={styles.reject}>Admin note: {garage.rejectionReason}</Text> : null}
          <Text style={styles.muted}>Commission: {garage.commissionRate ?? '10'}% • Rating: {garage.ratingAvg ? Number(garage.ratingAvg).toFixed(1) : '—'} ({garage.totalReviews ?? 0} reviews)</Text>
          {garage.verificationStatus !== 'APPROVED' ? (
            <Button title="Resubmit for verification" onPress={() => router.push('/garage/pending-approval')} />
          ) : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Business details</Text>
          <Field label="Garage name" value={name} onChange={setName} />
          <Field label="Phone" value={phone} onChange={setPhone} keyboardType="phone-pad" />
          <Field label="Address" value={address} onChange={setAddress} />
          <Field label="City" value={city} onChange={setCity} />
          <LocationPreviewCard
            value={picked}
            onChange={(loc) => {
              setPicked(loc);
              if (loc?.address) setAddress(loc.address);
              if (loc?.city) setCity(loc.city);
            }}
          />
          <Text style={styles.label}>Fulfillment model</Text>
          <View style={styles.segRow}>
            {(['GARAGE_DROPOFF', 'MOBILE_SERVICE'] as const).map((f) => (
              <Pressable key={f} onPress={() => setFulfillment(f)} style={[styles.segBtn, fulfillment === f && styles.segBtnActive]}>
                <Text style={[styles.segText, fulfillment === f && styles.segTextActive]}>{f === 'MOBILE_SERVICE' ? 'Mobile service' : 'Garage drop-off'}</Text>
              </Pressable>
            ))}
          </View>
          <Field label="Operating hours" value={hoursText} onChange={setHoursText} />
          <View style={styles.rowBetween}>
            <Text style={styles.labelInline}>Accepting orders</Text>
            <Switch value={accepting} onValueChange={setAccepting} trackColor={{ true: colors.brandBlue, false: colors.border }} />
          </View>
          <PhotoPicker assets={cover} onChange={setCover} label="Cover photo" max={1} />
          <PhotoPicker assets={gallery} onChange={setGallery} label="Gallery photos" max={6} />
          <Button title={saving ? 'Saving…' : 'Save profile'} loading={saving} onPress={() => { void save(); }} />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Password</Text>
          <Field label="Current password" value={currentPw} onChange={setCurrentPw} secure />
          <Field label="New password" value={newPw} onChange={setNewPw} secure />
          <Button title={pwBusy ? 'Updating…' : 'Change password'} variant="dark" loading={pwBusy} onPress={() => { void submitPassword(); }} />
        </View>

        <Button title="Sign out" variant="outline" onPress={() => { void logout(); }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function Field({ label, value, onChange, keyboardType, secure }: { label: string; value: string; onChange: (v: string) => void; keyboardType?: 'phone-pad' | 'decimal-pad'; secure?: boolean }) {
  return (
    <View>
      <Text style={styles.label}>{label}</Text>
      <TextInput style={styles.input} value={value} onChangeText={onChange} keyboardType={keyboardType} secureTextEntry={secure} placeholderTextColor={colors.textMuted} accessibilityLabel={label} />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, justifyContent: 'center', padding: 24 },
  mt: { marginTop: 14 },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  eyebrow: { fontSize: 11, fontWeight: '800', color: colors.brandBlue, letterSpacing: 0.8 },
  title: { fontSize: 24, fontWeight: '800', color: colors.textPrimary },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, gap: 10, ...cardShadow },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.textPrimary },
  muted: { fontSize: 13, color: colors.textSecondary },
  reject: { fontSize: 13, color: colors.danger, backgroundColor: colors.dangerSoft, borderRadius: radius.md, padding: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  label: { fontSize: 12, fontWeight: '700', color: colors.textPrimary, marginBottom: 4 },
  labelInline: { fontSize: 13, fontWeight: '700', color: colors.textPrimary },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: colors.textPrimary, backgroundColor: colors.inputBackground },
  segRow: { flexDirection: 'row', gap: 8 },
  segBtn: { flex: 1, alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingVertical: 11 },
  segBtnActive: { borderColor: colors.brandBlue, backgroundColor: colors.brandBlueSoft },
  segText: { fontSize: 13, fontWeight: '700', color: colors.textSecondary },
  segTextActive: { color: colors.brandBlue },
});
