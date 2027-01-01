import { useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAdminGarage, useAdminMutations } from '@/hooks/admin-queries';
import { colors, radius, cardShadow } from '@/theme';
import { Button } from '@/components/Button';
import { StatusBadge } from '@/components/StatusBadge';
import { ConfirmReasonModal } from '@/components/ConfirmReasonModal';
import { BookingTrackingMap } from '@/components/BookingTrackingMap';
import { formatDateTime } from '@/utils/formatters';

type Action = 'APPROVE' | 'REJECT' | 'SUSPEND';

export default function AdminGarageDetail() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const { data, isLoading, refetch } = useAdminGarage(id);
  const mutations = useAdminMutations();
  const [pendingAction, setPendingAction] = useState<Action | null>(null);
  const [commission, setCommission] = useState('');

  if (isLoading) return <SafeAreaView style={styles.safe}><ActivityIndicator color={colors.navy} style={{ marginTop: 60 }} /></SafeAreaView>;
  const garage = data?.garage;
  if (!garage) {
    return <SafeAreaView style={styles.safe}><View style={styles.center}><Text style={styles.title}>Garage not found</Text><Button title="Back" onPress={() => router.back()} style={styles.mt} /></View></SafeAreaView>;
  }

  const doVerify = async (reason: string) => {
    if (!pendingAction) return;
    try {
      await mutations.verifyGarage.mutateAsync({ id, dto: { action: pendingAction, reason: reason || undefined } });
      setPendingAction(null);
      void refetch();
    } catch (err) {
      Alert.alert('Action failed', (err as Error)?.message ?? 'Please try again.');
    }
  };

  const saveCommission = async () => {
    const value = Number(commission);
    if (!commission || Number.isNaN(value) || value < 0 || value > 100) { Alert.alert('Invalid rate', 'Enter a commission rate between 0 and 100 (e.g. 12.5).'); return; }
    try {
      await mutations.patchGarage.mutateAsync({ id, dto: { commissionRate: value } });
      Alert.alert('Saved', `Commission rate set to ${value}%.`);
      void refetch();
    } catch (err) {
      Alert.alert('Could not save', (err as Error)?.message ?? 'Please try again.');
    }
  };

  const openDocument = (uri: string, label: string) => {
    if (/^https?:\/\//i.test(uri)) {
      void Linking.openURL(uri).catch(() => Alert.alert('Could not open', `Could not open ${label}.`));
    } else {
      Alert.alert(label, uri);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} accessibilityLabel="Back"><Ionicons name="arrow-back" size={18} color={colors.textPrimary} /></Pressable>
          <Text style={styles.title}>Garage</Text>
        </View>

        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.garageName}>{garage.name}</Text>
            <StatusBadge status={garage.verificationStatus ?? 'PENDING'} />
          </View>
          <Text style={styles.muted}>{garage.address ?? '—'} • {garage.city ?? ''} • {garage.phone ?? 'No phone'}</Text>
          <Text style={styles.muted}>{garage.fulfillmentType === 'MOBILE_SERVICE' ? 'Mobile service' : 'Garage drop-off'} • Radius {garage.serviceRadiusKm ?? 10} km • Accepting: {garage.isAcceptingOrders === false ? 'No' : 'Yes'}</Text>
          <Text style={styles.muted}>Rating: {garage.ratingAvg ? Number(garage.ratingAvg).toFixed(1) : '—'} ({garage.totalReviews ?? 0} reviews) • Commission {garage.commissionRate ?? 10}%</Text>
          {garage.rejectionReason ? <Text style={styles.reason}>Note: {garage.rejectionReason}</Text> : null}
          {garage.verifiedAt ? <Text style={styles.muted}>Verified {formatDateTime(garage.verifiedAt)}</Text> : null}
        </View>

        {garage.latitude != null && garage.longitude != null ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Location</Text>
            <BookingTrackingMap
              garageLocation={{ latitude: garage.latitude, longitude: garage.longitude }}
              garageLabel={garage.name}
              statusLabel={garage.verificationStatus ?? 'PENDING'}
            />
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Location</Text>
            <Text style={styles.muted}>No pinned coordinates — this garage won&apos;t appear in nearby discovery until the owner pins a location.</Text>
          </View>
        )}

        {data?.owner ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Owner</Text>
            <Text style={styles.body}>{data.owner.fullName || 'Unnamed'} • {data.owner.phone ?? data.owner.email ?? '—'} • {data.owner.role}</Text>
            {data.owner.id ? <Pressable onPress={() => router.push({ pathname: '/admin/user/[id]', params: { id: data.owner.id } })}><Text style={styles.link}>View owner account</Text></Pressable> : null}
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Verification documents</Text>
          {garage.verificationDocs?.length ? garage.verificationDocs.map((uri: string, i: number) => (
            <Pressable key={i} onPress={() => openDocument(uri, `Document ${i + 1}`)} accessibilityRole="button">
              <Text style={styles.doc} numberOfLines={1}>Document {i + 1}: {uri} ›</Text>
            </Pressable>
          )) : <Text style={styles.muted}>No documents uploaded.</Text>}
          {garage.businessLicenseUrl ? (
            <Pressable onPress={() => openDocument(garage.businessLicenseUrl as string, 'Business license')} accessibilityRole="button">
              <Text style={styles.doc} numberOfLines={1}>License: {garage.businessLicenseUrl} ›</Text>
            </Pressable>
          ) : null}
          {garage.coverImageUrl ? (
            <Pressable onPress={() => openDocument(garage.coverImageUrl as string, 'Cover image')} accessibilityRole="button">
              <Text style={styles.doc} numberOfLines={1}>Cover: {garage.coverImageUrl} ›</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Services offered</Text>
          {(data?.services ?? []).length ? (data.services ?? []).map((s: any) => (
            <View key={s.id} style={styles.rowBetween}><Text style={styles.body}>{s.serviceName ?? s.name ?? s.serviceId?.slice(0, 8) ?? 'Service'}</Text><Text style={styles.muted}>₹{s.basePrice ?? '—'} • {s.isAvailable ? 'Available' : 'Off'}</Text></View>
          )) : <Text style={styles.muted}>No services configured.</Text>}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Recent bookings</Text>
          {(data?.recentRequests ?? []).length ? (data.recentRequests ?? []).map((r: any) => (
            <Pressable key={r.id} onPress={() => router.push({ pathname: '/admin/request/[id]', params: { id: r.id } })} style={styles.reqRow}>
              <Text style={styles.body}>#{r.id.slice(0, 8)} • {r.servicePackage ?? r.serviceType} • {formatDateTime(r.createdAt)}</Text>
              <StatusBadge status={r.status} />
            </Pressable>
          )) : <Text style={styles.muted}>No bookings yet.</Text>}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Commission rate (%)</Text>
          <View style={styles.row}>
            <TextInput style={[styles.input, styles.flex]} placeholder={String(garage.commissionRate ?? 10)} placeholderTextColor={colors.textMuted} keyboardType="decimal-pad" value={commission} onChangeText={setCommission} accessibilityLabel="Commission rate" />
          </View>
          <Button title="Save commission rate" variant="outline" onPress={() => { void saveCommission(); }} />
        </View>

        <View style={styles.actions}>
          {garage.verificationStatus !== 'APPROVED' ? <Button title="Approve garage" onPress={() => setPendingAction('APPROVE')} /> : null}
          {garage.verificationStatus !== 'REJECTED' ? <Button title="Reject with reason" variant="outline" onPress={() => setPendingAction('REJECT')} /> : null}
          <Button title={garage.verificationStatus === 'SUSPENDED' ? 'Reactivate (approve)' : 'Suspend garage'} variant="danger" onPress={() => setPendingAction(garage.verificationStatus === 'SUSPENDED' ? 'APPROVE' : 'SUSPEND')} />
        </View>
      </ScrollView>

      <ConfirmReasonModal
        visible={!!pendingAction}
        title={pendingAction === 'APPROVE' ? 'Approve this garage?' : pendingAction === 'REJECT' ? 'Reject this garage?' : 'Suspend this garage?'}
        message={pendingAction === 'APPROVE' ? 'The owner will be notified and can start receiving bookings.' : 'The owner will be notified with your reason. This is audit-logged.'}
        confirmLabel={pendingAction === 'APPROVE' ? 'Approve' : pendingAction === 'REJECT' ? 'Reject garage' : 'Suspend garage'}
        requireReason={pendingAction !== 'APPROVE'}
        danger={pendingAction !== 'APPROVE'}
        loading={mutations.verifyGarage.isPending}
        onCancel={() => setPendingAction(null)}
        onConfirm={(reason) => { void doVerify(reason); }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', padding: 24 },
  mt: { marginTop: 12 },
  content: { padding: 16, gap: 14, paddingBottom: 36 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', ...cardShadow },
  title: { fontSize: 20, fontWeight: '800', color: colors.textPrimary },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, gap: 8, ...cardShadow },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.textPrimary },
  garageName: { fontSize: 17, fontWeight: '800', color: colors.textPrimary },
  muted: { fontSize: 13, color: colors.textSecondary, lineHeight: 19 },
  body: { fontSize: 14, color: colors.textPrimary },
  reason: { fontSize: 13, color: colors.danger, backgroundColor: colors.dangerSoft, borderRadius: radius.md, padding: 10 },
  doc: { fontSize: 12, color: colors.brandBlue },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row: { flexDirection: 'row', gap: 8 },
  link: { color: colors.navy, fontSize: 14, fontWeight: '800' },
  reqRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingVertical: 6 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: colors.textPrimary, backgroundColor: colors.inputBackground },
  actions: { gap: 10 },
});
