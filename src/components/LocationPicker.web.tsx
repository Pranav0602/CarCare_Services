import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocationPicker, type PickedLocation } from '@/hooks/useLocationPicker';
import {
  geoResultAddressLine,
  parseCoordinatePair,
  type GeoAddressResult,
  type LatLng,
} from '@/utils/geo';
import { Button } from './Button';
import { colors, radius, spacing } from '@/theme';
import type { LocationPickerProps } from './LocationPicker';

/**
 * Web fallback for LocationPicker: react-native-maps has no web support, so
 * the web flow is search (server geo proxy) + browser geolocation + manual
 * coordinates, with the same confirm contract as the native picker.
 */
export function LocationPicker({ visible, onClose, onConfirm, initial, title = 'Pick location', confirmLabel = 'Confirm location' }: LocationPickerProps) {
  const { status, error, search, locateCurrent } = useLocationPicker();
  const [picked, setPicked] = useState<PickedLocation | null>(
    initial ? { latitude: initial.latitude, longitude: initial.longitude, address: '', city: '', source: 'map' } : null,
  );
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeoAddressResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [latText, setLatText] = useState(initial ? String(initial.latitude) : '');
  const [lngText, setLngText] = useState(initial ? String(initial.longitude) : '');
  const [manualError, setManualError] = useState<string | null>(null);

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

  const selectResult = useCallback((r: GeoAddressResult) => {
    setPicked({
      latitude: r.latitude,
      longitude: r.longitude,
      address: geoResultAddressLine(r),
      city: r.city ?? '',
      source: 'search',
    });
    setResults([]);
  }, []);

  const handleUseCurrent = useCallback(async () => {
    const loc = await locateCurrent();
    if (loc) setPicked(loc);
  }, [locateCurrent]);

  const applyManual = useCallback(() => {
    try {
      const coords: LatLng | null = parseCoordinatePair(latText, lngText);
      setManualError(null);
      if (coords) setPicked({ ...coords, address: '', city: '', source: 'manual' });
    } catch (err) {
      setManualError((err as Error).message);
    }
  }, [latText, lngText]);

  const locating = status === 'locating';

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <ScrollView contentContainerStyle={styles.root} keyboardShouldPersistTaps="handled">
        <View style={styles.headerRow}>
          <Pressable onPress={onClose} style={styles.iconBtn} accessibilityLabel="Close location picker">
            <Ionicons name="arrow-back" size={20} color={colors.textPrimary} />
          </Pressable>
          <Text style={styles.title}>{title}</Text>
        </View>

        <Pressable onPress={() => void handleUseCurrent()} disabled={locating} style={styles.currentBtn} accessibilityRole="button">
          {locating ? (
            <ActivityIndicator size="small" color={colors.brandBlue} />
          ) : (
            <Ionicons name="locate-outline" size={18} color={colors.brandBlue} />
          )}
          <Text style={styles.currentBtnText}>{locating ? 'Locating…' : 'Use current location'}</Text>
        </Pressable>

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

        <View style={styles.searchBox}>
          <Ionicons name="search" size={16} color={colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={(t) => void handleSearch(t)}
            placeholder="Search area, city or address"
            placeholderTextColor={colors.textMuted}
            accessibilityLabel="Search for a place"
          />
          {searching ? <ActivityIndicator size="small" color={colors.brandBlue} /> : null}
        </View>

        {results.map((r, i) => (
          <Pressable key={`${r.latitude}-${r.longitude}-${i}`} onPress={() => selectResult(r)} style={styles.resultRow}>
            <Ionicons name="location-outline" size={16} color={colors.brandOrange} />
            <Text style={styles.resultText} numberOfLines={2}>
              {geoResultAddressLine(r) || `${r.latitude.toFixed(5)}, ${r.longitude.toFixed(5)}`}
            </Text>
          </Pressable>
        ))}

        <View style={styles.manualCard}>
          <Text style={styles.manualTitle}>Enter coordinates manually</Text>
          <View style={styles.row}>
            <TextInput
              style={[styles.input, styles.flex]}
              value={latText}
              onChangeText={setLatText}
              placeholder="Latitude"
              placeholderTextColor={colors.textMuted}
              keyboardType="decimal-pad"
              accessibilityLabel="Latitude"
            />
            <TextInput
              style={[styles.input, styles.flex]}
              value={lngText}
              onChangeText={setLngText}
              placeholder="Longitude"
              placeholderTextColor={colors.textMuted}
              keyboardType="decimal-pad"
              accessibilityLabel="Longitude"
            />
          </View>
          {manualError ? <Text style={styles.errorText}>{manualError}</Text> : null}
          <Button title="Use these coordinates" variant="outline" onPress={applyManual} />
        </View>

        {picked ? (
          <View style={styles.pickedCard}>
            <Text style={styles.pickedAddress}>{picked.address || 'Pinned location'}</Text>
            {picked.city ? <Text style={styles.pickedCity}>{picked.city}</Text> : null}
            <Text style={styles.coords}>
              {picked.latitude.toFixed(5)}, {picked.longitude.toFixed(5)}
            </Text>
          </View>
        ) : null}

        <Button title={confirmLabel} onPress={() => picked && onConfirm(picked)} disabled={!picked} />
      </ScrollView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  iconBtn: {
    width: 42, height: 42, borderRadius: 21, backgroundColor: colors.surface,
    alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.borderLight,
  },
  title: { fontSize: 17, fontWeight: '800', color: colors.textPrimary },
  currentBtn: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, alignSelf: 'flex-start',
    backgroundColor: colors.brandBlueSoft, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
  },
  currentBtnText: { fontSize: 13, fontWeight: '700', color: colors.brandBlue },
  alertCard: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.md, gap: spacing.sm },
  alertText: { fontSize: 13, color: colors.textSecondary, lineHeight: 18 },
  settingsBtn: { alignSelf: 'flex-start', backgroundColor: colors.brandBlueSoft, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  settingsText: { color: colors.brandBlue, fontWeight: '700', fontSize: 13 },
  searchBox: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.borderLight,
    paddingHorizontal: spacing.md, height: 46,
  },
  searchInput: { flex: 1, fontSize: 14, color: colors.textPrimary },
  resultRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderLight, padding: spacing.md,
  },
  resultText: { flex: 1, fontSize: 13, color: colors.textPrimary },
  manualCard: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderLight, padding: spacing.md, gap: spacing.sm },
  manualTitle: { fontSize: 13, fontWeight: '700', color: colors.textPrimary },
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: colors.textPrimary, backgroundColor: colors.inputBackground },
  errorText: { fontSize: 12, color: colors.danger },
  pickedCard: { backgroundColor: colors.brandBlueSoft, borderRadius: radius.lg, padding: spacing.md, gap: 2 },
  pickedAddress: { fontSize: 14, fontWeight: '700', color: colors.textPrimary },
  pickedCity: { fontSize: 13, color: colors.textSecondary },
  coords: { fontSize: 11, color: colors.textMuted, marginTop: 4 },
});
