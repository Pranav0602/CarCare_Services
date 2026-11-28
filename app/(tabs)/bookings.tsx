import { StyleSheet, Text, TouchableOpacity, View, FlatList } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';

import { STATUS_LABELS } from '@/constants/services';
import { useServiceRequests, useVehicles } from '@/hooks/queries';
import { formatDateTime, formatMoney, formatVehicleLabel } from '@/utils/formatters';
import type { ServiceRequestWithGarage } from '@/types';

export default function Bookings() {
  const { data: requests, isLoading, refetch } = useServiceRequests();
  const { data: vehicles } = useVehicles();

  const active = requests ?? [];

  const renderItem = ({ item }: { item: ServiceRequestWithGarage }) => {
    const statusColor =
      item.status === 'COMPLETED' ? '#047857' : item.status === 'CANCELLED' ? '#DC2626' : '#2563EB';
    const vehicle = vehicles?.find((v) => v.id === item.vehicleId);
    return (
      <TouchableOpacity style={styles.card} onPress={() => router.push(`/booking/${item.id}`)}>
        <View style={styles.topRow}>
          <Text style={styles.garageName}>{item.garageName}</Text>
          <Text style={[styles.status, { backgroundColor: statusColor }]}>{STATUS_LABELS[item.status] ?? item.status}</Text>
        </View>
        {vehicle ? (
          <Text style={styles.vehicle}>{formatVehicleLabel(vehicle)}</Text>
        ) : null}
        <View style={styles.footer}>
          <Text style={styles.time}>{formatDateTime(item.createdAt)}</Text>
          {item.totalAmount ? <Text style={styles.total}>{formatMoney(item.totalAmount)}</Text> : null}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Bookings</Text>
      </View>
      {isLoading ? (
        <Text style={styles.loading}>Loading…</Text>
      ) : active.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="car-outline" color="#9CA3AF" size={40} />
          <Text style={styles.emptyText}>No service requests yet</Text>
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
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 16, paddingTop: 8, marginBottom: 8 },
  title: { fontSize: 22, fontWeight: '700', color: '#111827' },
  loading: { color: '#6B7280', fontSize: 14, paddingHorizontal: 16 },
  empty: { alignItems: 'center', justifyContent: 'center', flex: 1, gap: 8 },
  emptyText: { color: '#6B7280', fontSize: 14 },
  list: { paddingHorizontal: 16, paddingBottom: 16, gap: 10 },
  card: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 14, padding: 14, gap: 6 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  garageName: { fontSize: 15, fontWeight: '700', color: '#111827' },
  status: { fontSize: 11, fontWeight: '700', color: '#FFFFFF', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  vehicle: { fontSize: 13, color: '#6B7280' },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  time: { fontSize: 11, color: '#9CA3AF' },
  total: { fontSize: 13, fontWeight: '600', color: '#111827' },
});
