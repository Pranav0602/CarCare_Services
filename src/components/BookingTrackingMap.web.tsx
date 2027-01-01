import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing } from '@/theme';
import type { BookingTrackingMapProps } from './BookingTrackingMap';

/** Web fallback: react-native-maps has no web support — show a compact status card instead. */
export function BookingTrackingMap({ customerLabel, garageLabel, statusLabel, onNavigate, customerLocation, garageLocation }: BookingTrackingMapProps) {
  if (!customerLocation && !garageLocation) return null;
  return (
    <View style={styles.wrap}>
      {statusLabel ? (
        <View style={styles.statusPill}>
          <View style={styles.statusDot} />
          <Text style={styles.statusText}>{statusLabel}</Text>
        </View>
      ) : null}
      <Text style={styles.row}>🏠 {customerLabel ?? 'Customer location'}</Text>
      <Text style={styles.row}>🔧 {garageLabel ?? 'Garage location'}</Text>
      {onNavigate ? (
        <Pressable onPress={onNavigate} style={styles.navBtn} accessibilityRole="button">
          <Ionicons name="navigate-outline" size={15} color={colors.brandBlue} />
          <Text style={styles.navText}>Navigate</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.surfaceMuted, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderLight, padding: spacing.md, gap: spacing.sm },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: colors.navy, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#FB923C' },
  statusText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  row: { fontSize: 13, color: colors.textPrimary },
  navBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  navText: { fontSize: 13, fontWeight: '700', color: colors.brandBlue },
});
