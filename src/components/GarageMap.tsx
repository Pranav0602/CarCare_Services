import { StyleSheet, View, Text } from 'react-native';
import MapView, { Callout, Marker } from 'react-native-maps';
import { useCallback } from 'react';
import { formatMoney, formatDistance } from '@/utils/formatters';
import type { Garage } from '@/types';

interface GarageMapProps {
  userLocation?: { latitude: number; longitude: number; accuracy?: number } | null;
  garages: Garage[];
  selectedGarageId?: string;
  onPressGarage: (garage: Garage) => void;
}

export function GarageMap({ userLocation, garages, selectedGarageId, onPressGarage }: GarageMapProps) {
  const onMarkerPress = useCallback((garage: Garage) => () => onPressGarage(garage), [onPressGarage]);

  if (!userLocation) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyText}>Waiting for your location…</Text>
      </View>
    );
  }

  return (
    <MapView
      style={styles.map}
      initialRegion={{
        latitude: userLocation.latitude,
        longitude: userLocation.longitude,
        latitudeDelta: 0.05,
        longitudeDelta: 0.05,
      }}
      region={{
        latitude: userLocation.latitude,
        longitude: userLocation.longitude,
        latitudeDelta: 0.05,
        longitudeDelta: 0.05,
      }}
    >
      <Marker
        key="user"
        coordinate={{ latitude: userLocation.latitude, longitude: userLocation.longitude }}
        title="Your location"
        pinColor="#2563EB"
      />
      {garages.map((garage) => (
        <Marker
          key={garage.id}
          coordinate={{
            latitude: garage.latitude ?? userLocation.latitude,
            longitude: garage.longitude ?? userLocation.longitude,
          }}
          title={garage.name}
          description={formatMoney(garage.services?.find((s) => s.basePrice != null)?.basePrice ?? null)}
          pinColor={selectedGarageId === garage.id ? '#047857' : '#DC2626'}
          onPress={onMarkerPress(garage)}
        >
          <Callout tooltip>
            <View style={styles.callout}>
              <Text style={styles.calloutTitle}>{garage.name}</Text>
              {garage.distanceMeters != null ? <Text style={styles.calloutSub}>{formatDistance(garage.distanceMeters)}</Text> : null}
              <Text style={styles.calloutPrice}>
                from {formatMoney(garage.services?.find((s) => s.basePrice != null)?.basePrice ?? null)}
              </Text>
            </View>
          </Callout>
        </Marker>
      ))}
    </MapView>
  );
}

const styles = StyleSheet.create({
  map: { flex: 1 },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F9FAFB' },
  emptyText: { color: '#6B7280', fontSize: 14 },
  callout: { padding: 8, minWidth: 140 },
  calloutTitle: { fontSize: 14, fontWeight: '700', color: '#111827' },
  calloutSub: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  calloutPrice: { fontSize: 13, fontWeight: '600', color: '#2563EB', marginTop: 2 },
});
