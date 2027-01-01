import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import MapView, { PROVIDER_GOOGLE, type Region } from 'react-native-maps';
import { Ionicons } from '@expo/vector-icons';
import { useLocationPicker, type PickedLocation } from '@/hooks/useLocationPicker';
import { isValidCoordinatePair, regionAround, type GeoAddressResult, type LatLng } from '@/utils/geo';
import { MINIMAL_MAP_STYLE } from './mapStyle';
import { Button } from './Button';
import { colors, radius, spacing } from '@/theme';

export interface LocationPickerProps {
  visible: boolean;
  onClose: () => void;
  onConfirm: (picked: PickedLocation) => void;
  initial?: LatLng | null;
  title?: string;
  confirmLabel?: string;
}

const FALLBACK_CENTER: LatLng = { latitude: 28.6139, longitude: 77.209 }; // New Delhi

export function LocationPicker({
  visible,
  onClose,
  onConfirm,
  initial,
  title = 'Pick location',
  confirmLabel = 'Confirm location',
}: LocationPickerProps) {
  const { status, error, reverseGeocode, search, locateCurrent } = useLocationPicker();
  const mapRef = useRef<MapView>(null);
  const [lift] = useState(() => new Animated.Value(0));
  const reverseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [center, setCenter] = useState<LatLng>(initial ?? FALLBACK_CENTER);
  const [initialRegion] = useState(() => regionAround(initial ?? FALLBACK_CENTER));
  const [addressText, setAddressText] = useState('');
  const [cityText, setCityText] = useState('');
  const [resolving, setResolving] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeoAddressResult[]>([]);
  const [searching, setSearching] = useState(false);

  const animateLift = useCallback(
    (to: number) => {
      Animated.timing(lift, { toValue: to, duration: 140, useNativeDriver: true }).start();
    },
    [lift],
  );

  const applyCoords = useCallback(
    async (coords: LatLng, source: PickedLocation['source']) => {
      setCenter(coords);
      setResolving(true);
      try {
        const picked = await reverseGeocode(coords, source);
        setAddressText(picked.address);
        setCityText(picked.city);
        return picked;
      } finally {
        setResolving(false);
      }
    },
    [reverseGeocode],
  );

  /* eslint-disable react-hooks/set-state-in-effect -- seed center from `initial` whenever the sheet opens */
  useEffect(() => {
    if (!visible) return;
    if (initial && isValidCoordinatePair(initial.latitude, initial.longitude)) {
      setCenter(initial);
      void applyCoords(initial, 'map');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const handleRegionChange = useCallback(() => animateLift(1), [animateLift]);

  const handleRegionChangeComplete = useCallback(
    (region: Region) => {
      animateLift(0);
      const coords = { latitude: region.latitude, longitude: region.longitude };
      setCenter(coords);
      if (reverseTimer.current) clearTimeout(reverseTimer.current);
      reverseTimer.current = setTimeout(() => {
        void applyCoords(coords, 'map');
      }, 350);
    },
    [animateLift, applyCoords],
  );

  const handleUseCurrent = useCallback(async () => {
    const picked = await locateCurrent();
    if (!picked) return;
    setCenter(picked);
    setAddressText(picked.address);
    setCityText(picked.city);
    mapRef.current?.animateToRegion(regionAround(picked, 0.01), 600);
  }, [locateCurrent]);

  const handleSearch = useCallback(
    async (text: string) => {
      setQuery(text);
      if (text.trim().length < 3) {
        setResults([]);
        return;
      }
      setSearching(true);
      try {
        setResults((await search(text)).slice(0, 6));
      } finally {
        setSearching(false);
      }
    },
    [search],
  );

  const selectResult = useCallback(
    (result: GeoAddressResult) => {
      const coords = { latitude: result.latitude, longitude: result.longitude };
      setCenter(coords);
      setAddressText(result.formattedAddress ?? '');
      setCityText(result.city ?? '');
      setResults([]);
      setQuery(result.formattedAddress ?? '');
      mapRef.current?.animateToRegion(regionAround(coords, 0.01), 600);
    },
    [],
  );

  const handleConfirm = useCallback(() => {
    if (!isValidCoordinatePair(center.latitude, center.longitude)) return;
    onConfirm({ latitude: center.latitude, longitude: center.longitude, address: addressText, city: cityText, source: 'map' });
  }, [center, addressText, cityText, onConfirm]);

  const pinTranslateY = lift.interpolate({ inputRange: [0, 1], outputRange: [0, -14] });
  const pinScale = lift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] });
  const locating = status === 'locating';

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <MapView
          ref={mapRef}
          style={styles.map}
          provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
          initialRegion={initialRegion}
          customMapStyle={MINIMAL_MAP_STYLE}
          showsUserLocation
          showsMyLocationButton={false}
          showsCompass={false}
          onRegionChange={handleRegionChange}
          onRegionChangeComplete={handleRegionChangeComplete}
        />

        {/* Fixed center pin */}
        <View pointerEvents="none" style={styles.pinWrap}>
          <Animated.View
            style={[
              styles.pin,
              { transform: [{ translateY: pinTranslateY }, { scale: pinScale }] },
            ]}
          >
            <Ionicons name="location" size={30} color={colors.brandOrange} />
          </Animated.View>
          <View style={styles.pinShadow} />
        </View>

        {/* Top bar: back + search */}
        <View style={styles.topBar}>
          <View style={styles.searchRow}>
            <Pressable onPress={onClose} style={styles.iconBtn} accessibilityLabel="Close location picker">
              <Ionicons name="arrow-back" size={20} color={colors.textPrimary} />
            </Pressable>
            <View style={styles.searchBox}>
              <Ionicons name="search" size={16} color={colors.textMuted} />
              <TextInput
                style={styles.searchInput}
                value={query}
                onChangeText={(t) => void handleSearch(t)}
                placeholder="Search area, city or address"
                placeholderTextColor={colors.textMuted}
                returnKeyType="search"
                accessibilityLabel="Search for a place"
              />
              {searching ? <ActivityIndicator size="small" color={colors.brandBlue} /> : null}
            </View>
          </View>
          <Text style={styles.titleLabel}>{title}</Text>
          {results.length > 0 ? (
            <View style={styles.resultsCard}>
              {results.map((r, i) => (
                <Pressable
                  key={`${r.latitude}-${r.longitude}-${i}`}
                  onPress={() => selectResult(r)}
                  style={[styles.resultRow, i > 0 && styles.resultRowBorder]}
                >
                  <Ionicons name="location-outline" size={16} color={colors.brandOrange} />
                  <Text style={styles.resultText} numberOfLines={2}>
                    {r.formattedAddress ?? `${r.latitude.toFixed(5)}, ${r.longitude.toFixed(5)}`}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        {/* Error / permission states */}
        {(status === 'denied' || status === 'unavailable') && error ? (
          <View style={styles.alertCard}>
            <Text style={styles.alertText}>{error}</Text>
            {status === 'denied' ? (
              <Pressable onPress={() => void Linking.openSettings()} style={styles.settingsBtn} accessibilityRole="button">
                <Text style={styles.settingsText}>Open Settings</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {/* Bottom confirmation card */}
        <View style={styles.bottomCard}>
          <View style={styles.bottomRow}>
            <View style={styles.flex}>
              {resolving ? (
                <View style={styles.resolvingRow}>
                  <ActivityIndicator size="small" color={colors.brandOrange} />
                  <Text style={styles.addressMuted}>Finding address…</Text>
                </View>
              ) : (
                <>
                  <Text style={styles.addressMain} numberOfLines={2}>
                    {addressText || 'Drag the map to pin an exact spot'}
                  </Text>
                  {cityText ? <Text style={styles.addressSub}>{cityText}</Text> : null}
                </>
              )}
              <Text style={styles.coords}>
                {center.latitude.toFixed(5)}, {center.longitude.toFixed(5)}
              </Text>
            </View>
            <Pressable
              onPress={() => void handleUseCurrent()}
              disabled={locating}
              style={styles.currentBtn}
              accessibilityRole="button"
              accessibilityLabel="Use current location"
            >
              {locating ? (
                <ActivityIndicator size="small" color={colors.brandBlue} />
              ) : (
                <Ionicons name="locate-outline" size={20} color={colors.brandBlue} />
              )}
              <Text style={styles.currentBtnText}>{locating ? 'Locating…' : 'Use current location'}</Text>
            </Pressable>
          </View>
          <Button
            title={confirmLabel}
            onPress={handleConfirm}
            disabled={resolving || !isValidCoordinatePair(center.latitude, center.longitude)}
            loading={resolving}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  map: { flex: 1 },
  pinWrap: { position: 'absolute', top: '50%', left: '50%', marginLeft: -15, marginTop: -42, alignItems: 'center' },
  pin: { alignItems: 'center', justifyContent: 'center' },
  pinShadow: { width: 14, height: 4, borderRadius: 999, backgroundColor: 'rgba(15,23,42,0.35)', marginTop: 2 },
  topBar: { position: 'absolute', top: 0, left: 0, right: 0, padding: spacing.md, gap: spacing.sm },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  iconBtn: {
    width: 42, height: 42, borderRadius: 21, backgroundColor: colors.surface,
    alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderLight,
  },
  searchBox: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderLight,
    paddingHorizontal: spacing.md, height: 46,
  },
  searchInput: { flex: 1, fontSize: 14, color: colors.textPrimary },
  titleLabel: { fontSize: 12, fontWeight: '700', color: colors.textSecondary, marginLeft: 6 },
  resultsCard: {
    backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderLight,
    overflow: 'hidden', marginLeft: 50,
  },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md },
  resultRowBorder: { borderTopWidth: 1, borderTopColor: colors.borderLight },
  resultText: { flex: 1, fontSize: 13, color: colors.textPrimary },
  alertCard: {
    position: 'absolute', top: 118, left: spacing.md, right: spacing.md,
    backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border,
    padding: spacing.md, gap: spacing.sm,
  },
  alertText: { fontSize: 13, color: colors.textSecondary, lineHeight: 18 },
  settingsBtn: { alignSelf: 'flex-start', backgroundColor: colors.brandBlueSoft, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  settingsText: { color: colors.brandBlue, fontWeight: '700', fontSize: 13 },
  bottomCard: {
    position: 'absolute', left: spacing.md, right: spacing.md, bottom: spacing.lg,
    backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderLight,
    padding: spacing.lg, gap: spacing.md,
  },
  bottomRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  resolvingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  addressMuted: { fontSize: 13, color: colors.textSecondary },
  addressMain: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
  addressSub: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  coords: { fontSize: 11, color: colors.textMuted, marginTop: 4 },
  currentBtn: {
    alignItems: 'center', gap: 4, backgroundColor: colors.brandBlueSoft, borderRadius: radius.lg,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm, minWidth: 96,
  },
  currentBtnText: { fontSize: 11, fontWeight: '700', color: colors.brandBlue, textAlign: 'center' },
});
