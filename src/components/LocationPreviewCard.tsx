import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LocationPicker } from './LocationPicker';
import { useLocationPicker, type PickedLocation } from '@/hooks/useLocationPicker';
import { parseCoordinatePair } from '@/utils/geo';
import { colors, radius, spacing } from '@/theme';

interface LocationPreviewCardProps {
  value: PickedLocation | null;
  onChange: (picked: PickedLocation | null) => void;
  /** Label for the confirm button inside the picker. */
  confirmLabel?: string;
}

/**
 * Mini-map style location summary used in garage setup/profile and the
 * address form: shows the picked address/coords with "Change on Map" and
 * "Use Current Location" actions, plus a collapsed manual-coordinates
 * fallback for when GPS/geocoding is unavailable.
 */
export function LocationPreviewCard({ value, onChange, confirmLabel = 'Confirm Garage Location' }: LocationPreviewCardProps) {
  const { locateCurrent, status } = useLocationPicker();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [latText, setLatText] = useState('');
  const [lngText, setLngText] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);
  const locating = status === 'locating';

  const handleUseCurrent = useCallback(async () => {
    const picked = await locateCurrent();
    if (picked) onChange(picked);
  }, [onChange, locateCurrent]);

  const applyManual = useCallback(() => {
    try {
      const coords = parseCoordinatePair(latText, lngText);
      setManualError(null);
      onChange(coords ? { ...coords, address: '', city: '', source: 'manual' } : null);
    } catch (err) {
      setManualError((err as Error).message);
    }
  }, [latText, lngText, onChange]);

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={styles.iconWrap}>
          <Ionicons name="location" size={20} color={colors.brandOrange} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.main} numberOfLines={2}>
            {value?.address || 'No location pinned yet'}
          </Text>
          {value?.city ? <Text style={styles.sub}>{value.city}</Text> : null}
          {value ? (
            <Text style={styles.coords}>
              {value.latitude.toFixed(5)}, {value.longitude.toFixed(5)}
            </Text>
          ) : (
            <Text style={styles.sub}>Pin your garage so nearby customers can find you.</Text>
          )}
        </View>
      </View>

      <View style={styles.actionsRow}>
        <Pressable onPress={() => setPickerOpen(true)} style={styles.primaryBtn} accessibilityRole="button">
          <Ionicons name="map-outline" size={16} color="#FFFFFF" />
          <Text style={styles.primaryBtnText}>Change on Map</Text>
        </Pressable>
        <Pressable
          onPress={() => void handleUseCurrent()}
          disabled={locating}
          style={styles.secondaryBtn}
          accessibilityRole="button"
        >
          {locating ? (
            <ActivityIndicator size="small" color={colors.brandBlue} />
          ) : (
            <Ionicons name="locate-outline" size={16} color={colors.brandBlue} />
          )}
          <Text style={styles.secondaryBtnText}>{locating ? 'Locating…' : 'Use Current Location'}</Text>
        </Pressable>
      </View>

      <Pressable onPress={() => setAdvancedOpen((v) => !v)} style={styles.advancedToggle} accessibilityRole="button">
        <Text style={styles.advancedToggleText}>Advanced / Enter coordinates manually</Text>
        <Ionicons name={advancedOpen ? 'chevron-up' : 'chevron-down'} size={14} color={colors.textMuted} />
      </Pressable>

      {advancedOpen ? (
        <View style={styles.manualWrap}>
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
          <Pressable onPress={applyManual} style={styles.applyBtn} accessibilityRole="button">
            <Text style={styles.applyBtnText}>Use coordinates</Text>
          </Pressable>
        </View>
      ) : null}

      <LocationPicker
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        initial={value}
        confirmLabel={confirmLabel}
        title="Garage location"
        onConfirm={(picked) => {
          onChange(picked);
          setPickerOpen(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border,
    borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  iconWrap: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: colors.brandOrangeSoft,
    alignItems: 'center', justifyContent: 'center',
  },
  main: { fontSize: 14, fontWeight: '700', color: colors.textPrimary },
  sub: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  coords: { fontSize: 11, color: colors.textMuted, marginTop: 4 },
  actionsRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  primaryBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.brandOrange, borderRadius: radius.pill,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  secondaryBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: colors.brandBlueSoft, borderRadius: radius.pill,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
  },
  secondaryBtnText: { color: colors.brandBlue, fontSize: 13, fontWeight: '700' },
  advancedToggle: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingTop: spacing.xs },
  advancedToggleText: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  manualWrap: { gap: spacing.sm },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: colors.textPrimary, backgroundColor: colors.inputBackground },
  errorText: { fontSize: 12, color: colors.danger },
  applyBtn: { alignSelf: 'flex-start', backgroundColor: colors.navy, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  applyBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
});
