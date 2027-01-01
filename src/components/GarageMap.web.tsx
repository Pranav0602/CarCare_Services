import { forwardRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { formatDistance, minServicePrice, formatMoney } from '@/utils/formatters';
import { colors, radius, spacing } from '@/theme';
import type { Garage } from '@/types';
import type { GarageMapHandle } from './GarageMap';

interface GarageMapWebProps {
  userLocation?: { latitude: number; longitude: number; accuracy?: number } | null;
  garages: Garage[];
  selectedGarageId?: string;
  onPressGarage: (garage: Garage) => void;
  radiusMeters?: number;
  onRegionChangeComplete?: (region: never) => void;
}

/**
 * Web fallback for GarageMap: react-native-maps doesn't support web, so the
 * web build shows a tappable list of nearby garages instead of a map. The
 * imperative handle is a no-op — selection still syncs via props.
 */
export const GarageMap = forwardRef<GarageMapHandle, GarageMapWebProps>(function GarageMap(
  { garages, selectedGarageId, onPressGarage },
  _ref,
) {
  if (!garages.length) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>No garages to show on the map yet.</Text>
      </View>
    );
  }
  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.header}>Nearby garages (map view is in the mobile app)</Text>
      {garages.map((garage) => {
        const selected = selectedGarageId === garage.id;
        const minPrice = minServicePrice(garage.services);
        return (
          <Pressable
            key={garage.id}
            onPress={() => onPressGarage(garage)}
            style={[styles.row, selected && styles.rowSelected]}
            accessibilityRole="button"
            accessibilityLabel={garage.name}
          >
            <View style={styles.flex}>
              <Text style={styles.name} numberOfLines={1}>{garage.name}</Text>
              <Text style={styles.meta} numberOfLines={1}>
                {garage.address ?? garage.city ?? ''}
                {garage.distanceMeters != null ? ` • ${formatDistance(garage.distanceMeters)}` : ''}
              </Text>
            </View>
            {garage.ratingAvg != null && garage.totalReviews ? (
              <Text style={styles.badge}>★ {Number(garage.ratingAvg).toFixed(1)}</Text>
            ) : minPrice != null ? (
              <Text style={styles.badge}>{formatMoney(minPrice)}</Text>
            ) : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surfaceMuted },
  content: { padding: spacing.md, gap: spacing.sm },
  header: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg, backgroundColor: colors.surfaceMuted },
  emptyText: { color: colors.textSecondary, fontSize: 14 },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderLight, padding: spacing.md,
  },
  rowSelected: { borderColor: colors.brandOrange, backgroundColor: colors.brandOrangeSoft },
  flex: { flex: 1 },
  name: { fontSize: 14, fontWeight: '800', color: colors.textPrimary },
  meta: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  badge: { fontSize: 12, fontWeight: '800', color: colors.navy, backgroundColor: colors.surfaceMuted, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4, overflow: 'hidden' },
});
