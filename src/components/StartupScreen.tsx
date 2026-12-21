import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme';

/** Explicit startup loading state shown while secure-store hydration resolves. */
export function StartupScreen({ label = 'Loading…' }: { label?: string }) {
  return (
    <View style={styles.container} accessibilityLabel="Loading application">
      <View style={styles.logo}>
        <Ionicons name="car-sport" size={28} color="#FFFFFF" />
      </View>
      <Text style={styles.brand}>
        Auto<Text style={styles.brandAccent}>Care</Text>
      </Text>
      <ActivityIndicator size="large" color={colors.brandOrange} />
      <Text style={styles.text}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, gap: 12 },
  logo: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: colors.brandOrange,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: { fontSize: 22, fontWeight: '800', color: colors.textPrimary, letterSpacing: -0.5 },
  brandAccent: { color: colors.brandOrange },
  text: { color: colors.textSecondary, fontSize: 14 },
});
