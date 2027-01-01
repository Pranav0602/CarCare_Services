import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAdminUser, useAdminMutations } from '@/hooks/admin-queries';
import { colors, radius, cardShadow } from '@/theme';
import { Button } from '@/components/Button';
import { StatusBadge } from '@/components/StatusBadge';
import { ConfirmReasonModal } from '@/components/ConfirmReasonModal';
import { formatDateTime } from '@/utils/formatters';

const ROLES = ['CUSTOMER', 'GARAGE_OWNER', 'ADMIN'];

export default function AdminUserDetail() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  const { data, isLoading, refetch } = useAdminUser(id);
  const mutations = useAdminMutations();
  const [statusVisible, setStatusVisible] = useState(false);
  const [roleVisible, setRoleVisible] = useState(false);
  const [revokeVisible, setRevokeVisible] = useState(false);
  const [pickedRole, setPickedRole] = useState<string>('CUSTOMER');

  /* eslint-disable react-hooks/set-state-in-effect -- seed the role picker from the loaded user's actual role */
  useEffect(() => {
    if (data?.user?.role) setPickedRole(data.user.role);
  }, [data?.user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  /* eslint-enable react-hooks/set-state-in-effect */

  if (isLoading) return <SafeAreaView style={styles.safe}><ActivityIndicator color={colors.navy} style={{ marginTop: 60 }} /></SafeAreaView>;
  const user = data?.user;
  if (!user) return <SafeAreaView style={styles.safe}><View style={styles.center}><Text style={styles.title}>User not found</Text><Button title="Back" onPress={() => router.back()} style={styles.mt} /></View></SafeAreaView>;

  const isSuspended = (user.accountStatus ?? 'ACTIVE') !== 'ACTIVE';

  const run = async (fn: () => Promise<unknown>, msg: string) => {
    try { await fn(); Alert.alert('Done', msg); void refetch(); }
    catch (err) { Alert.alert('Action failed', (err as Error)?.message ?? 'Please try again.'); }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} accessibilityLabel="Back"><Ionicons name="arrow-back" size={18} color={colors.textPrimary} /></Pressable>
          <Text style={styles.title}>User</Text>
        </View>

        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.name}>{user.fullName || 'Unnamed user'}</Text>
            <StatusBadge status={user.accountStatus ?? 'ACTIVE'} />
          </View>
          <Text style={styles.muted}>{user.role} • {user.phone ?? '—'} • {user.email ?? '—'}</Text>
          <Text style={styles.muted}>Joined {formatDateTime(user.createdAt)}{user.lastLoginAt ? ` • Last login ${formatDateTime(user.lastLoginAt)}` : ''}</Text>
          {user.suspensionReason ? <Text style={styles.reason}>Suspension: {user.suspensionReason}</Text> : null}
          <Text style={styles.muted}>Bookings: {data.bookingCount ?? 0} • Vehicles: {(data.vehicles ?? []).length} • Addresses: {(data.addresses ?? []).length}</Text>
        </View>

        {(data.addresses ?? []).length ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Saved addresses</Text>
            {(data.addresses ?? []).map((a: any) => (
              <Text key={a.id} style={styles.body}>{[a.label, a.addressLine1, a.city, a.postalCode].filter(Boolean).join(' • ')}{a.latitude != null ? ` (${Number(a.latitude).toFixed(4)}, ${Number(a.longitude).toFixed(4)})` : ''}</Text>
            ))}
          </View>
        ) : null}

        {(data.vehicles ?? []).length ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Vehicles</Text>
            {(data.vehicles ?? []).map((v: any) => <Text key={v.id} style={styles.body}>{[v.make, v.model, v.year, v.licensePlate].filter(Boolean).join(' • ')}</Text>)}
          </View>
        ) : null}

        {(data.garages ?? []).length ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Garages owned</Text>
            {(data.garages ?? []).map((g: any) => (
              <Pressable key={g.id} onPress={() => router.push({ pathname: '/admin/garage/[id]', params: { id: g.id } })} style={styles.rowBetween}>
                <Text style={styles.body}>{g.name}</Text><StatusBadge status={g.verificationStatus ?? 'PENDING'} />
              </Pressable>
            ))}
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Account controls</Text>
          <Button title={isSuspended ? 'Reactivate account' : 'Suspend account'} variant={isSuspended ? 'primary' : 'danger'} onPress={() => setStatusVisible(true)} />
          <Text style={styles.label}>Change role to:</Text>
          <View style={styles.chipRow}>
            {ROLES.map((r) => (
              <Pressable key={r} onPress={() => setPickedRole(r)} style={[styles.chip, pickedRole === r && styles.chipActive]}><Text style={[styles.chipText, pickedRole === r && styles.chipTextActive]}>{r}</Text></Pressable>
            ))}
          </View>
          <Button title="Change role…" variant="outline" onPress={() => setRoleVisible(true)} />
          <Button title="Revoke all sessions" variant="outline" onPress={() => setRevokeVisible(true)} />
          <Text style={styles.hint}>Role changes and suspensions revoke refresh tokens immediately and are audit-logged. You cannot suspend yourself or the last active admin.</Text>
        </View>

        {(data.auditTrail ?? []).length ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Audit trail</Text>
            {(data.auditTrail ?? []).slice(0, 8).map((a: any) => (
              <View key={a.id} style={styles.auditRow}><Text style={styles.body}>{a.action}</Text><Text style={styles.muted}>{formatDateTime(a.createdAt)}</Text></View>
            ))}
          </View>
        ) : null}
      </ScrollView>

      <ConfirmReasonModal visible={statusVisible} title={isSuspended ? 'Reactivate this account?' : 'Suspend this account?'} message={isSuspended ? 'The user will be able to sign in again immediately.' : 'The user will be signed out everywhere right away.'} confirmLabel={isSuspended ? 'Reactivate' : 'Suspend'} requireReason={!isSuspended} danger={!isSuspended} loading={mutations.updateUserStatus.isPending} onCancel={() => setStatusVisible(false)} onConfirm={(reason) => { setStatusVisible(false); void run(() => mutations.updateUserStatus.mutateAsync({ id, dto: { status: isSuspended ? 'ACTIVE' : 'SUSPENDED', reason: reason || undefined } }), isSuspended ? 'Account reactivated.' : 'Account suspended.'); }} />
      <ConfirmReasonModal visible={roleVisible} title={`Change role to ${pickedRole}?`} message="Their sessions will be revoked and they must sign in again with the new role." confirmLabel="Change role" requireReason={false} loading={mutations.updateUserRole.isPending} onCancel={() => setRoleVisible(false)} onConfirm={() => { setRoleVisible(false); void run(() => mutations.updateUserRole.mutateAsync({ id, role: pickedRole }), 'Role updated.'); }} />
      <ConfirmReasonModal visible={revokeVisible} title="Revoke all sessions?" message="The user will be signed out on every device and must sign in again. This does not change their password or account status." confirmLabel="Revoke sessions" requireReason={false} danger loading={mutations.revokeSessions.isPending} onCancel={() => setRevokeVisible(false)} onConfirm={() => { setRevokeVisible(false); void run(() => mutations.revokeSessions.mutateAsync(id), 'All sessions revoked.'); }} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, justifyContent: 'center', padding: 24 },
  mt: { marginTop: 12 },
  content: { padding: 16, gap: 14, paddingBottom: 36 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', ...cardShadow },
  title: { fontSize: 20, fontWeight: '800', color: colors.textPrimary },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, gap: 8, ...cardShadow },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.textPrimary },
  name: { fontSize: 17, fontWeight: '800', color: colors.textPrimary },
  muted: { fontSize: 13, color: colors.textSecondary, lineHeight: 19 },
  body: { fontSize: 14, color: colors.textPrimary },
  reason: { fontSize: 13, color: colors.danger, backgroundColor: colors.dangerSoft, borderRadius: radius.md, padding: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: 12, fontWeight: '800', color: colors.textPrimary },
  hint: { fontSize: 12, color: colors.textMuted, lineHeight: 17 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 8 },
  chipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { fontSize: 12, fontWeight: '800', color: colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  auditRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
});
