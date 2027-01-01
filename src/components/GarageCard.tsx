import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { formatDistance, formatMoney, minServicePrice } from '@/utils/formatters';
import type { Garage } from '@/types';
import { colors, radius, cardShadow } from '@/theme';

interface GarageCardProps {
  garage: Garage;
  selected?: boolean;
  onPress?: (garage: Garage) => void;
}

export function GarageCard({ garage, selected, onPress }: GarageCardProps) {
  const distance = garage.distanceMeters != null ? formatDistance(garage.distanceMeters) : null;
  const minPrice = minServicePrice(garage.services);
  const price = minPrice != null ? formatMoney(minPrice) : null;
  const rating = garage.totalReviews && garage.ratingAvg != null ? Number(garage.ratingAvg) : null;

  return (
    <TouchableOpacity
      style={[styles.card, selected && styles.cardSelected]}
      onPress={() => {
        if (onPress) {
          onPress(garage);
          return;
        }
        router.push({
          pathname: '/request/new',
          params: { garageId: garage.id, garageName: garage.name },
        });
      }}
      activeOpacity={0.9}
      accessibilityRole="button"
      accessibilityLabel={`Book at ${garage.name}`}
    >
      <View style={styles.header}>
        <Text style={styles.name} numberOfLines={1}>
          {garage.name}
        </Text>
        {garage.isVerified ? <Text style={styles.verifiedBadge}>Verified</Text> : null}
      </View>
      {garage.address ? (
        <View style={styles.metaRow}>
          <Ionicons name="location-outline" size={12} color={colors.textMuted} />
          <Text style={styles.meta} numberOfLines={1}>
            {garage.address}
          </Text>
        </View>
      ) : null}
      {distance || garage.totalReviews ? (
        <View style={styles.metaRow}>
          {distance ? <Text style={styles.distance}>{distance} away</Text> : null}
          {rating != null && Number.isFinite(rating) ? (
            <Text style={styles.rating}>
              <Ionicons name="star" size={11} color={colors.amber} /> {rating.toFixed(1)} ({garage.totalReviews})
            </Text>
          ) : null}
        </View>
      ) : null}
      {price ? <Text style={styles.price}>from {price}</Text> : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: radius.lg,
    padding: 14,
    gap: 6,
    ...cardShadow,
  },
  cardSelected: {
    borderColor: colors.brandOrange,
    borderWidth: 2,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { fontSize: 14, fontWeight: '800', color: colors.textPrimary, flex: 1 },
  verifiedBadge: {
    backgroundColor: colors.successSoft,
    color: '#047857',
    fontSize: 9,
    fontWeight: '800',
    textTransform: 'uppercase',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  meta: { fontSize: 12, color: colors.textSecondary, flex: 1 },
  distance: { fontSize: 12, fontWeight: '600', color: colors.success },
  rating: { fontSize: 12, color: colors.warning },
  price: { fontSize: 13, fontWeight: '800', color: colors.brandOrangeDark },
});
