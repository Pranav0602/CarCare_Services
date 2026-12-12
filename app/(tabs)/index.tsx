import { StyleSheet, Text, View, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useEffect } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';

import { GarageMap } from '@/components/GarageMap';
import { GarageCarousel } from '@/components/GarageCarousel';
import { Button } from '@/components/Button';
import { ManualLocationFallback } from '@/components/ManualLocationFallback';
import { useUserLocation } from '@/hooks/useUserLocation';
import { useNearbyGarages } from '@/hooks/queries';
import { useMapStore, RADIUS_OPTIONS } from '@/store/map.store';
import { SERVICE_CATEGORIES } from '@/constants/services';
import type { Garage } from '@/types';

const RADIUS_LABELS: Record<number, string> = { 2500: '2.5 km', 5000: '5 km', 10000: '10 km', 25000: '25 km' };

export default function Discover() {
  const { location, error: locationError, status: locationStatus, fetch: fetchLocation, retry, setLocation } = useUserLocation();
  const map = useMapStore();
  const {
    data: garages,
    isLoading,
    error: queryError,
    refetch,
    isFetching,
  } = useNearbyGarages({
    latitude: map.latitude ?? null,
    longitude: map.longitude ?? null,
    radiusMeters: map.radiusMeters,
    category: map.category,
    available: map.availableOnly ? true : undefined,
    minRating: map.minRating ?? undefined,
  });

  // Kick off location once on mount.
  useEffect(() => {
    void fetchLocation();
  }, [fetchLocation]);

  const onPressGarage = (garage: Garage) => {
    router.push({ pathname: '/request/new', params: { garageId: garage.id, garageName: garage.name } });
  };

  const radiusLabel = RADIUS_LABELS[map.radiusMeters] ?? `${Math.round(map.radiusMeters / 1000)} km`;
  const hasLocation = map.latitude != null && map.longitude != null;
  const locationDenied = locationStatus === 'permission-denied';
  const locationUnavailable = locationStatus === 'unavailable';
  const locationLoading = locationStatus === 'loading';
  // Map + list always reflect the SAME location + result set.
  const displayLocation = location ?? (hasLocation ? { latitude: map.latitude!, longitude: map.longitude! } : null);
  const list = garages ?? [];

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Explore garages near you</Text>
        <Button title={locationLoading ? 'Locating…' : 'Retry location'} variant="outline" onPress={() => void retry()} disabled={locationLoading} />
      </View>

      {/* Location status states */}
      {locationLoading ? (
        <View style={styles.banner}><ActivityIndicator color="#2563EB" /><Text style={styles.bannerText}>Acquiring your location…</Text></View>
      ) : null}
      {locationDenied ? (
        <View style={styles.bannerWarn}>
          <Text style={styles.bannerText}>Location permission denied. Enable location in settings, retry, or set your location manually.</Text>
        </View>
      ) : null}
      {locationUnavailable ? (
        <View style={styles.bannerWarn}>
          <Text style={styles.bannerText}>Location unavailable{locationError ? `: ${locationError}` : ''}. Retry or set it manually.</Text>
        </View>
      ) : null}

      <GarageMap userLocation={displayLocation} garages={list} onPressGarage={onPressGarage} />

      {(locationDenied || locationUnavailable || !hasLocation) && !locationLoading ? (
        <ManualLocationFallback
          onResolved={(loc) => setLocation({ latitude: loc.latitude, longitude: loc.longitude, accuracy: 0 })}
        />
      ) : null}

      <View style={styles.filters}>
        <Text style={styles.filtersTitle}>Filters</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {RADIUS_OPTIONS.map((r) => (
            <TouchableOpacity key={r} style={[styles.filterChip, map.radiusMeters === r && styles.filterChipActive]} onPress={() => map.setRadius(r)}>
              <Text style={[styles.filterLabel, map.radiusMeters === r && styles.filterLabelActive]}>{RADIUS_LABELS[r]}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {SERVICE_CATEGORIES.map((cat) => (
            <TouchableOpacity key={cat.id} style={[styles.filterChip, map.category === cat.id && styles.filterChipActive]} onPress={() => map.setCategory(map.category === cat.id ? undefined : cat.id)}>
              <Text style={[styles.filterLabel, map.category === cat.id && styles.filterLabelActive]}>{cat.name}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <TouchableOpacity style={styles.row} onPress={() => map.setAvailableOnly(!map.availableOnly)}>
          <Ionicons name={map.availableOnly ? 'checkbox' : 'checkbox-outline'} color="#2563EB" size={20} />
          <Text style={styles.rowLabel}>Available now</Text>
        </TouchableOpacity>
      </View>

      {/* Result states */}
      {!hasLocation && !locationLoading ? (
        <View style={styles.center}><Text style={styles.centerText}>Set your location to find nearby garages.</Text></View>
      ) : isLoading ? (
        <View style={styles.center}><ActivityIndicator color="#2563EB" /><Text style={styles.centerText}>Loading garages…</Text></View>
      ) : queryError ? (
        <View style={styles.center}>
          <Text style={styles.centerText}>Couldn&apos;t load garages.</Text>
          <Button title="Retry" variant="outline" onPress={() => void refetch()} disabled={isFetching} />
        </View>
      ) : list.length === 0 ? (
        <View style={styles.center}><Text style={styles.centerText}>No verified garages found within {radiusLabel}.</Text></View>
      ) : (
        <View style={styles.carouselSection}>
          <Text style={styles.sectionTitle}>Nearby garages</Text>
          <GarageCarousel garages={list} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 16, paddingTop: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  title: { fontSize: 22, fontWeight: '700', color: '#111827', flex: 1 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, backgroundColor: '#EFF6FF' },
  bannerWarn: { padding: 12, backgroundColor: '#FEF3C7' },
  bannerText: { fontSize: 13, color: '#374151', flex: 1 },
  filters: { gap: 10, paddingHorizontal: 16, paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  filtersTitle: { fontSize: 13, fontWeight: '700', color: '#6B7280', textTransform: 'uppercase', letterSpacing: 0.5 },
  filterRow: { gap: 8, paddingVertical: 6 },
  filterChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: '#D1D5DB' },
  filterChipActive: { backgroundColor: '#EFF6FF', borderColor: '#2563EB' },
  filterLabel: { fontSize: 12, color: '#6B7280' },
  filterLabelActive: { color: '#2563EB', fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  rowLabel: { fontSize: 13, color: '#374151' },
  center: { padding: 24, alignItems: 'center', gap: 12 },
  centerText: { color: '#6B7280', fontSize: 14, textAlign: 'center' },
  carouselSection: { gap: 6, paddingBottom: 16 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#111827', paddingHorizontal: 16 },
});
