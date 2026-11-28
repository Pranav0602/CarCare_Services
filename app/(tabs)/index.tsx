import { StyleSheet, Text, View, ScrollView, TouchableOpacity } from 'react-native';
import { useEffect } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';

import { GarageMap } from '@/components/GarageMap';
import { GarageCarousel } from '@/components/GarageCarousel';
import { Button } from '@/components/Button';
import { ErrorText } from '@/components/ErrorText';
import { useUserLocation } from '@/hooks/useUserLocation';
import { useNearbyGarages } from '@/hooks/queries';
import { useMapStore, RADIUS_OPTIONS } from '@/store/map.store';
import { SERVICE_CATEGORIES } from '@/constants/services';
import type { Garage } from '@/types';

const RADIUS_LABELS: Record<number, string> = { 2500: '2.5 km', 5000: '5 km', 10000: '10 km', 25000: '25 km' };

export default function Discover() {
  const { location, error, requested, fetch: fetchLocation } = useUserLocation();
  const map = useMapStore();
  const { data: garages, isLoading, error: queryError } = useNearbyGarages({
    latitude: map.latitude ?? null,
    longitude: map.longitude ?? null,
    radiusMeters: map.radiusMeters,
    category: map.category,
    available: map.availableOnly ? true : undefined,
    minRating: map.minRating ?? undefined,
  });

  useEffect(() => {
    if (!location && !requested) fetchLocation();
  }, [location, requested, fetchLocation]);

  const onPressGarage = (garage: Garage) => {
    router.push({ pathname: '/request/new', params: { garageId: garage.id, garageName: garage.name } });
  };

  const radiusLabel = RADIUS_LABELS[map.radiusMeters] ?? `${Math.round(map.radiusMeters / 1000)} km`;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Explore garages near you</Text>
        <Button title={requested ? `Radius: ${radiusLabel}` : 'Locate me'} variant="outline" onPress={fetchLocation} disabled={requested} />
      </View>

      <GarageMap userLocation={location} garages={garages ?? []} onPressGarage={onPressGarage} />

      <View style={styles.filters}>
        <Text style={styles.filtersTitle}>Filters</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {RADIUS_OPTIONS.map((r) => (
            <TouchableOpacity
              key={r}
              style={[styles.filterChip, map.radiusMeters === r && styles.filterChipActive]}
              onPress={() => map.setRadius(r)}
            >
              <Text style={[styles.filterLabel, map.radiusMeters === r && styles.filterLabelActive]}>{RADIUS_LABELS[r]}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {SERVICE_CATEGORIES.map((cat) => (
            <TouchableOpacity
              key={cat.id}
              style={[styles.filterChip, map.category === cat.id && styles.filterChipActive]}
              onPress={() => map.setCategory(map.category === cat.id ? undefined : cat.id)}
            >
              <Text style={[styles.filterLabel, map.category === cat.id && styles.filterLabelActive]}>{cat.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <TouchableOpacity style={styles.row} onPress={() => map.setAvailableOnly(!map.availableOnly)}>
          <Ionicons name={map.availableOnly ? 'checkbox' : 'checkbox-outline'} color="#2563EB" size={20} />
          <Text style={styles.rowLabel}>Available now</Text>
        </TouchableOpacity>
      </View>

      {isLoading ? (
        <View style={styles.center}>
          <Text style={styles.centerText}>Loading garages…</Text>
        </View>
      ) : null}
      {error ? <ErrorText text="Couldn't load garages. Pull down to retry." /> : null}
      {queryError ? <ErrorText text="Garages are unavailable. Pull down to retry." /> : null}
      {garages && garages.length === 0 && !isLoading ? (
        <View style={styles.center}>
          <Text style={styles.centerText}>No verified garages found within {radiusLabel}.</Text>
        </View>
      ) : null}
      {garages && garages.length > 0 ? (
        <View style={styles.carouselSection}>
          <Text style={styles.sectionTitle}>Nearby garages</Text>
          <GarageCarousel garages={garages} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 16, paddingTop: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  title: { fontSize: 22, fontWeight: '700', color: '#111827', flex: 1 },
  filters: { gap: 10, paddingHorizontal: 16, paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  filtersTitle: { fontSize: 13, fontWeight: '700', color: '#6B7280', textTransform: 'uppercase', letterSpacing: 0.5 },
  filterRow: { gap: 8, paddingVertical: 6 },
  filterChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: '#D1D5DB' },
  filterChipActive: { backgroundColor: '#EFF6FF', borderColor: '#2563EB' },
  filterLabel: { fontSize: 12, color: '#6B7280' },
  filterLabelActive: { color: '#2563EB', fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  rowLabel: { fontSize: 13, color: '#374151' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  centerText: { color: '#6B7280', fontSize: 14 },
  carouselSection: { gap: 6, paddingBottom: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#111827', paddingHorizontal: 16 },
});
