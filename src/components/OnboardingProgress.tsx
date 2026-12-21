import { StyleSheet, Text, View, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme';

/** Prototype onboarding header: logo, "Step X of 3" pill, orange progress bar. */
export function OnboardingProgress({ step }: { step: 1 | 2 | 3 }) {
  const pct = (step / 3) * 100;
  return (
    <View style={styles.header}>
      <View style={styles.topRow}>
        <View style={styles.brandRow}>
          <View style={styles.logo}>
            <Ionicons name="car-sport" size={16} color="#FFFFFF" />
          </View>
          <Text style={styles.brand}>
            Auto<Text style={styles.brandAccent}>Care</Text>
          </Text>
        </View>
        <Text style={styles.stepPill}>Step {step} of 3</Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${pct}%` }]} />
      </View>
    </View>
  );
}

export function SkipButton({ label = 'Skip for now', onPress }: { label?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityLabel={label} style={styles.skip}>
      <Text style={styles.skipText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { marginBottom: 20, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logo: {
    width: 32,
    height: 32,
    borderRadius: 12,
    backgroundColor: colors.brandOrange,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: { fontSize: 16, fontWeight: '800', color: colors.textPrimary, letterSpacing: -0.3 },
  brandAccent: { color: colors.brandOrange },
  stepPill: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textSecondary,
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: 'hidden',
  },
  track: { height: 6, backgroundColor: colors.surfaceMuted, borderRadius: 999, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: colors.brandOrange, borderRadius: 999 },
  skip: { alignItems: 'center', paddingVertical: 12 },
  skipText: { color: colors.textSecondary, fontSize: 14, fontWeight: '600' },
});
