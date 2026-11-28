import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { formatDistance, formatMoney } from '@/utils/formatters';
import type { Garage } from '@/types';

interface GarageCardProps {
  garage: Garage;
}

export function GarageCard({ garage }: GarageCardProps) {
  const distance = garage.distanceMeters != null ? formatDistance(garage.distanceMeters) : null;
  const price = garage.services?.find((s) => s.basePrice != null)?.basePrice;

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={() => {
        router.push({
          pathname: '/request/new',
          params: { garageId: garage.id, garageName: garage.name },
        });
      }}
    >
      <View style={styles.header}>
        <Text style={styles.name}>{garage.name}</Text>
        {garage.isVerified ? <Text style={styles.verifiedBadge}>Verified</Text> : null}
      </View>
      {garage.address ? <Text style={styles.meta}>{garage.address}</Text> : null}
      {distance ? (
        <View style={styles.metaRow}>
          <Text style={styles.distance}>{distance} away</Text>
          {garage.totalReviews ? <Text style={styles.rating}>&#9733; {garage.ratingAvg ?? '0'} ({garage.totalReviews})</Text> : null}
        </View>
      ) : null}
      {price ? <Text style={styles.price}>from {formatMoney(price)}</Text> : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    gap: 6,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { fontSize: 16, fontWeight: '700', color: '#111827' },
  verifiedBadge: { backgroundColor: '#047857', color: '#FFFFFF', fontSize: 10, fontWeight: '600', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999 },
  meta: { fontSize: 12, color: '#6B7280', flex: 1 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  distance: { fontSize: 12, color: '#047857' },
  rating: { fontSize: 12, color: '#F59E0B' },
  price: { fontSize: 13, fontWeight: '600', color: '#2563EB' },
});
