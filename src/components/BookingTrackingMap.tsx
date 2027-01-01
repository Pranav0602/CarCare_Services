import { useMemo, useRef } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { isValidCoordinatePair, type LatLng } from '@/utils/geo';
import { MINIMAL_MAP_STYLE } from './mapStyle';
import { colors } from '@/theme';

export interface BookingTrackingMapProps {
  customerLocation?: LatLng | null;
  garageLocation?: LatLng | null;
  customerLabel?: string;
  garageLabel?: string;
  /** Live status shown as a pill over the map (e.g. "In Progress"). */
  statusLabel?: string;
  /** Floating navigate action (opens the system maps app). */
  onNavigate?: () => void;
}

function validPoint(p?: LatLng | null): LatLng | null {
  if (!p || !isValidCoordinatePair(p.latitude, p.longitude)) return null;
  return { latitude: p.latitude, longitude: p.longitude };
}

/**
 * Live job-tracking map: customer + garage pins with a route line between
 * them (straight-line v1 — no Directions API), status pill overlay, and an
 * optional floating Navigate action. Region is uncontrolled; the camera
 * fits both points once on mount.
 */
export function BookingTrackingMap({ customerLocation, garageLocation, customerLabel, garageLabel, statusLabel, onNavigate }: BookingTrackingMapProps) {
  const mapRef = useRef<MapView>(null);
  const customer = validPoint(customerLocation);
  const garage = validPoint(garageLocation);

  const initialRegion = useMemo(() => {
    const center = garage ?? customer ?? { latitude: 28.6139, longitude: 77.209 };
    const span =
      customer && garage
        ? Math.max(Math.abs(customer.latitude - garage.latitude), Math.abs(customer.longitude - garage.longitude)) * 1.6
        : 0.02;
    return {
      ...center,
      latitudeDelta: Math.max(0.01, span),
      longitudeDelta: Math.max(0.01, span),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fitBoth = () => {
    if (!mapRef.current || !customer || !garage) return;
    mapRef.current.fitToCoordinates([customer, garage], {
      edgePadding: { top: 60, right: 60, bottom: 60, left: 60 },
      animated: true,
    });
  };

  if (!customer && !garage) return null;

  return (
    <View style={styles.wrap}>
      <MapView
        ref={mapRef}
        style={styles.map}
        provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
        initialRegion={initialRegion}
        customMapStyle={MINIMAL_MAP_STYLE}
        showsUserLocation={false}
        showsMyLocationButton={false}
        showsCompass={false}
        scrollEnabled
        onMapReady={fitBoth}
      >
        {customer && garage ? (
          <Polyline
            coordinates={[customer, garage]}
            strokeColor={colors.brandBlue}
            strokeWidth={3}
          />
        ) : null}
        {garage ? (
          <Marker coordinate={garage} title={garageLabel ?? 'Garage'} tracksViewChanges={false}>
            <View style={[styles.pin, styles.garagePin]}>
              <Ionicons name="construct" size={14} color="#FFFFFF" />
            </View>
          </Marker>
        ) : null}
        {customer ? (
          <Marker coordinate={customer} title={customerLabel ?? 'You'} tracksViewChanges={false}>
            <View style={[styles.pin, styles.customerPin]}>
              <Ionicons name="home" size={13} color="#FFFFFF" />
            </View>
          </Marker>
        ) : null}
      </MapView>

      {statusLabel ? (
        <View style={styles.statusPill}>
          <View style={styles.statusDot} />
          <Text style={styles.statusText}>{statusLabel}</Text>
        </View>
      ) : null}

      {onNavigate ? (
        <Pressable onPress={onNavigate} style={styles.navFab} accessibilityRole="button" accessibilityLabel="Navigate">
          <Ionicons name="navigate" size={18} color={colors.navy} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { height: 220, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: colors.borderLight, backgroundColor: colors.surfaceMuted },
  map: { flex: 1 },
  pin: {
    width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: '#FFFFFF', shadowColor: colors.navy, shadowOpacity: 0.25, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, elevation: 4,
  },
  garagePin: { backgroundColor: colors.navy },
  customerPin: { backgroundColor: colors.brandBlue },
  statusPill: {
    position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.navy, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FB923C' },
  statusText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  navFab: {
    position: 'absolute', right: 12, bottom: 12, width: 42, height: 42, borderRadius: 21,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: colors.navy, shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 5,
  },
});
