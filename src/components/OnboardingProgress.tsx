import { StyleSheet, Text, View, Pressable } from 'react-native';

export function OnboardingProgress({ step }: { step: 1 | 2 | 3 }) {
  return (
    <View style={styles.row}>
      {[1, 2, 3].map((n) => (
        <View key={n} style={[styles.dot, n <= step && styles.dotActive]} />
      ))}
      <Text style={styles.label}>Step {step} of 3</Text>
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 16 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#D1D5DB' },
  dotActive: { backgroundColor: '#2563EB' },
  label: { color: '#9CA3AF', fontSize: 12, marginLeft: 6 },
  skip: { alignItems: 'center', paddingVertical: 12 },
  skipText: { color: '#6B7280', fontSize: 14, fontWeight: '600' },
});

