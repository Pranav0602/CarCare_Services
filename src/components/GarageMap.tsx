import { memo, forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import MapView, { Circle, Marker, PROVIDER_GOOGLE, type Region } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { formatMoney, minServicePrice } from '@/utils/formatters';
import { isValidCoordinatePair, regionAround, regionFromRadiusMeters, type LatLng } from '@/utils/geo';
import { MINIMAL_MAP_STYLE } from './mapStyle';
import { colors } from '@/theme';
import type { Garage } from '@/types';

export interface GarageMapHandle {
  /** Animate the camera to a garage (carousel selection / marker tap). */
  animateToGarage: (garage: Garage) => void;
  /** Animate back to the user location (or given coords). */
  recenter: (to?: LatLng) => void;
}

interface GarageMapProps {
  userLocation?: { latitude: number; longitude: number; accuracy?: number } | null;
  garages: Garage[];
  selectedGarageId?: string;
  /** Called when a marker is tapped = select this garage on the map. */
  onPressGarage: (garage: Garage) => void;
  /** Search radius — drives the initial zoom so results are on-screen. */
  radiusMeters?: number;
  /** Fires when the user pans/zooms (for "Search this area"). */
  onRegionChangeComplete?: (region: Region) => void;
}

const GarageMarker = memo(function GarageMarker({
  garage,
  selected,
  onPress,
}: {
  garage: Garage;
  selected: boolean;
  onPress: (garage: Garage) => void;
}) {
  const rating = garage.totalReviews && garage.ratingAvg != null ? Number(garage.ratingAvg) : null;
  const minPrice = minServicePrice(garage.services);
  const label = rating != null && Number.isFinite(rating) ? `★ ${rating.toFixed(1)}` : minPrice != null ? formatMoney(minPrice) : null;
  const handlePress = useCallback(() => onPress(garage), [garage, onPress]);

  return (
    <Marker
      coordinate={{ latitude: garage.latitude as number, longitude: garage.longitude as number }}
      tracksViewChanges={selected}
      onPress={handlePress}
      accessibilityLabel={garage.name}
    >
      <View style={[styles.pill, selected ? styles.pillSelected : styles.pillDefault, selected && styles.pillScaled]}>
        {label ? (
          <Text style={[styles.pillText, selected ? styles.pillTextSelected : styles.pillTextDefault]}>{label}</Text>
        ) : (
          <Ionicons name="construct-outline" size={selected ? 16 : 13} color={selected ? '#FFFFFF' : colors.navy} />
        )}
      </View>
    </Marker>
  );
});

/**
 * Discovery map. Region is UNCONTROLLED (initialRegion only) — camera moves
 * happen imperatively via animateToRegion when the user recenters, selects a
 * garage from the carousel, or taps a marker. (The previous controlled
 * `region` prop snapped the map back on every pan/zoom.)
 */
export const GarageMap = memo(
  forwardRef<GarageMapHandle, GarageMapProps>(function GarageMap(
    { userLocation, garages, selectedGarageId, onPressGarage, radiusMeters = 5000, onRegionChangeComplete },
    ref,
  ) {
    const mapRef = useRef<MapView>(null);
    const hasCenteredRef = useRef(false);

    const validGarages = useMemo(
      () => garages.filter((g) => g.latitude != null && g.longitude != null && isValidCoordinatePair(g.latitude, g.longitude)),
      [garages],
    );

    const initialRegion = useMemo(() => {
      const first = validGarages[0];
      const center: LatLng = userLocation
        ? { latitude: userLocation.latitude, longitude: userLocation.longitude }
        : first?.latitude != null && first?.longitude != null
          ? { latitude: first.latitude, longitude: first.longitude }
          : { latitude: 28.6139, longitude: 77.209 };
      return regionFromRadiusMeters(radiusMeters, center);
      // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only by design: region is uncontrolled after mount
    }, []);

    // GPS arrives asynchronously after mount: fly there once, then leave the
    // camera to the user.
    useEffect(() => {
      if (userLocation && !hasCenteredRef.current) {
        hasCenteredRef.current = true;
        mapRef.current?.animateToRegion(regionFromRadiusMeters(radiusMeters, userLocation), 500);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userLocation?.latitude, userLocation?.longitude]);

    useImperativeHandle(ref, () => ({
      animateToGarage: (garage: Garage) => {
        if (garage.latitude == null || garage.longitude == null) return;
        mapRef.current?.animateToRegion(regionAround({ latitude: garage.latitude, longitude: garage.longitude }, 0.02), 500);
      },
      recenter: (to?: LatLng) => {
        const target = to ?? userLocation;
        if (!target) return;
        hasCenteredRef.current = true;
        mapRef.current?.animateToRegion(regionFromRadiusMeters(radiusMeters, target), 500);
      },
    }));

    if (!userLocation && validGarages.length === 0) {
      return (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyText}>Waiting for your location…</Text>
        </View>
      );
    }

    const accuracy = userLocation?.accuracy;

    return (
      <MapView
        ref={mapRef}
        style={styles.map}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        initialRegion={initialRegion}
        customMapStyle={MINIMAL_MAP_STYLE}
        showsUserLocation
        showsMyLocationButton={false}
        showsCompass={false}
        showsScale={false}
        onRegionChangeComplete={onRegionChangeComplete}
      >
        {userLocation && accuracy != null && accuracy > 0 ? (
          <Circle
            center={{ latitude: userLocation.latitude, longitude: userLocation.longitude }}
            radius={accuracy}
            strokeColor="rgba(37,99,235,0.35)"
            fillColor="rgba(37,99,235,0.12)"
          />
        ) : null}
        {validGarages.map((garage) => (
          <GarageMarker
            key={garage.id}
            garage={garage}
            selected={selectedGarageId === garage.id}
            onPress={onPressGarage}
          />
        ))}
      </MapView>
    );
  }),
);

const styles = StyleSheet.create({
  map: { flex: 1 },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.surfaceMuted },
  emptyText: { color: colors.textSecondary, fontSize: 14 },
  pill: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5,
    borderWidth: 1, shadowColor: colors.navy, shadowOpacity: 0.18, shadowRadius: 4, shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  pillDefault: { backgroundColor: '#FFFFFF', borderColor: colors.border },
  pillSelected: { backgroundColor: colors.navy, borderColor: colors.navy },
  pillScaled: { transform: [{ scale: 1.18 }] },
  pillText: { fontSize: 12, fontWeight: '800' },
  pillTextDefault: { color: colors.navy },
  pillTextSelected: { color: '#FFFFFF' },
});
