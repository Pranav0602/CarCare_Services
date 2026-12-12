import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useState } from 'react';
import * as Location from 'expo-location';
import * as Linking from 'expo-linking';
import { Ionicons } from '@expo/vector-icons';

/**
 * Manual location fallback shown when GPS permission is denied or location is
 * unavailable. Accepts a free-text address/city (geocoded on-device) OR
 * explicit latitude/longitude. Calls `onResolved` with coordinates.
 */
export function ManualLocationFallback({ onResolved }: { onResolved: (loc: { latitude: number; longitude: number }) => void }) {
  const [query, setQuery] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resolveAddress = async () => {
    if (!query.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const results = await Location.geocodeAsync(query.trim());
      const first = results?.[0];
      if (!first || !Number.isFinite(first.latitude) || !Number.isFinite(first.longitude)) {
        setError('Could not find that location. Try a city/ZIP or enter coordinates.');
      } else {
        onResolved({ latitude: first.latitude, longitude: first.longitude });
      }
    } catch {
      setError('Could not look up that address. Enter coordinates instead.');
    } finally {
      setBusy(false);
    }
  };

  const resolveCoords = () => {
    const la = Number(lat);
    const ln = Number(lng);
    if (!Number.isFinite(la) || !Number.isFinite(ln) || la < -90 || la > 90 || ln < -180 || ln > 180) {
      setError('Enter valid latitude (-90..90) and longitude (-180..180).');
      return;
    }
    setError(null);
    onResolved({ latitude: la, longitude: ln });
  };

  return (
    <View style={styles.box}>
      <Text style={styles.title}>Set location manually</Text>
      <Text style={styles.sub}>Enter a city/address, or paste coordinates.</Text>

      <View style={styles.row}>
        <TextInput
          style={[styles.input, styles.flex]}
          placeholder="City, address, or ZIP"
          value={query}
          onChangeText={setQuery}
          returnKeyType="search"
          onSubmitEditing={resolveAddress}
          accessibilityLabel="Manual location address"
        />
        <TouchableOpacity style={styles.btn} onPress={resolveAddress} disabled={busy || !query.trim()} accessibilityLabel="Find location">
          <Text style={styles.btnText}>{busy ? '…' : 'Find'}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.row}>
        <TextInput style={[styles.input, styles.flex]} placeholder="Latitude" keyboardType="numbers-and-punctuation" value={lat} onChangeText={setLat} accessibilityLabel="Latitude" />
        <TextInput style={[styles.input, styles.flex]} placeholder="Longitude" keyboardType="numbers-and-punctuation" value={lng} onChangeText={setLng} accessibilityLabel="Longitude" />
        <TouchableOpacity style={styles.btn} onPress={resolveCoords} accessibilityLabel="Use coordinates">
          <Text style={styles.btnText}>Set</Text>
        </TouchableOpacity>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <TouchableOpacity onPress={() => void Linking.openSettings()} style={styles.settings} accessibilityLabel="Open app settings">
        <Ionicons name="settings-outline" size={14} color="#2563EB" />
        <Text style={styles.settingsText}>Open app settings to enable location</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { margin: 16, padding: 14, borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 14, backgroundColor: '#F9FAFB', gap: 8 },
  title: { fontSize: 14, fontWeight: '700', color: '#111827' },
  sub: { fontSize: 12, color: '#6B7280' },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  flex: { flex: 1 },
  input: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 10, fontSize: 14, backgroundColor: '#FFFFFF' },
  btn: { backgroundColor: '#2563EB', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10 },
  btnText: { color: '#FFFFFF', fontWeight: '600' },
  error: { color: '#DC2626', fontSize: 12 },
  settings: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  settingsText: { color: '#2563EB', fontSize: 12 },
});
