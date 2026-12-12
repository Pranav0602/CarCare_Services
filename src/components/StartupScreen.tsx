import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

/** Explicit startup loading state shown while secure-store hydration resolves. */
export function StartupScreen({ label = 'Loading…' }: { label?: string }) {
  return (
    <View style={styles.container} accessibilityLabel="Loading application">
      <ActivityIndicator size="large" color="#2563EB" />
      <Text style={styles.text}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', gap: 12 },
  text: { color: '#6B7280', fontSize: 14 },
});
