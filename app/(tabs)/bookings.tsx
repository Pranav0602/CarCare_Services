import { StyleSheet, Text, TouchableOpacity, View, FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';

import { STATUS_LABELS } from '@/constants/services';
import { useServiceRequests, useVehicles } from '@/hooks/queries';
import { formatDateTime, formatMoney, formatVehicleLabel } from '@/utils/formatters';
import type { ServiceRequestWithGarage } from '@/types';
import { colors, radius, cardShadow } from '@/theme';

function statusTone(status: string): { bg: string; fg: string } {
  if (status === 'COMPLETED') return { bg: colors.successSoft, fg: '#047857' };
  if (status === 'CANCELLED') return { bg: colors.dangerSoft, fg: colors.danger };
  if (status === 'IN_PROGRESS' || status === 'ACCEPTED') return { bg: colors.brandOrangeSoft, fg: colors.brandOrangeDark };
  return { bg: colors.brandBlueSoft, fg: colors.brandBlue };
}

export default function Bookings() {
  const { data: requests, isLoading, refetch } = useServiceRequests();
  const { data: vehicles } = useVehicles();

  const active = requests ?? [];

  const renderItem = ({ item }: { item: ServiceRequestWithGarage }) => {
    const tone = statusTone(item.status);
    const vehicle = vehicles?.find((v) => v.id === item.vehicleId);
    const isLive = item.status === 'IN_PROGRESS' || item.status === 'ACCEPTED' || item.status === 'READY';
    return (
      <TouchableOpacity style={styles.card} onPress={() => router.push(`/booking/${item.id}`)} activeOpacity={0.9}>
        <View style={styles.topRow}>
          <Text style={styles.idLabel} numberOfLines={1}>
            ID: {item.id.slice(0, 12)}
          </Text>
          <Text style={[styles.status, { backgroundColor: tone.bg, color: tone.fg }]}>
            {STATUS_LABELS[item.status] ?? item.status}
          </Text>
        </View>
        <Text style={styles.serviceName} numberOfLines={1}>
          {item.servicePackage ?? item.garageName ?? 'Service request'}
        </Text>
        <Text style={styles.vehicle}>
          {[item.garageName, vehicle ? formatVehicleLabel(vehicle) : null].filter(Boolean).join(' • ')}
        </Text>
        <View style={styles.footer}>
          <Text style={styles.total}>{item.totalAmount ? formatMoney(item.totalAmount) : formatDateTime(item.createdAt)}</Text>
          {isLive ? (
            <View style={styles.trackBtn}>
              <Ionicons name="navigate" size={12} color="#FB923C" />
              <Text style={styles.trackBtnText}>Track</Text>
            </View>
          ) : item.status === 'COMPLETED' ? (
            <Text style={styles.bookAgain}>Book Again</Text>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.container}>
        <Text style={styles.title}>My Bookings</Text>
        {isLoading ? (
          <Text style={styles.loading}>Loading…</Text>
        ) : active.length === 0 ? (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Ionicons name="calendar-outline" color={colors.textMuted} size={28} />
            </View>
            <Text style={styles.emptyText}>No bookings yet</Text>
            <Text style={styles.emptySub}>Book a service from the Home tab.</Text>
            <TouchableOpacity style={styles.emptyCta} onPress={() => router.push('/(tabs)')} activeOpacity={0.9}>
              <Text style={styles.emptyCtaText}>Explore Services</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlatList
            data={active}
            renderItem={renderItem}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            showsVerticalScrollIndicator={false}
            onRefresh={refetch}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: { flex: 1 },
  title: { fontSize: 18, fontWeight: '800', color: colors.textPrimary, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 },
  loading: { color: colors.textSecondary, fontSize: 14, paddingHorizontal: 16 },
  empty: { alignItems: 'center', justifyContent: 'center', flex: 1, gap: 8, paddingHorizontal: 24 },
  emptyIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: colors.textPrimary, fontSize: 14, fontWeight: '700' },
  emptySub: { color: colors.textMuted, fontSize: 12 },
  emptyCta: { backgroundColor: colors.brandOrange, borderRadius: radius.md, paddingHorizontal: 16, paddingVertical: 10, marginTop: 8 },
  emptyCtaText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  list: { paddingHorizontal: 16, paddingBottom: 24, gap: 12 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, gap: 6, ...cardShadow },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  idLabel: { fontSize: 10, fontWeight: '700', color: colors.textMuted },
  status: { fontSize: 10, fontWeight: '800', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  serviceName: { fontSize: 14, fontWeight: '800', color: colors.textPrimary },
  vehicle: { fontSize: 12, color: colors.textSecondary },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, marginTop: 4, borderTopWidth: 1, borderTopColor: colors.borderLight },
  total: { fontSize: 14, fontWeight: '800', color: colors.textPrimary },
  trackBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.navy, borderRadius: radius.md, paddingHorizontal: 10, paddingVertical: 6 },
  trackBtnText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  bookAgain: { fontSize: 12, fontWeight: '700', color: colors.brandOrangeDark },
});
