import { StyleSheet, Text, View, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme';

export function EmptyState({ icon = 'cube-outline', title, message, actionLabel, onAction }: { icon?: keyof typeof Ionicons.glyphMap; title: string; message?: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <View style={styles.wrap}>
      <View style={styles.iconWrap}><Ionicons name={icon} size={28} color={colors.textMuted} /></View>
      <Text style={styles.title}>{title}</Text>
      {message ? <Text style={styles.message}>{message}</Text> : null}
      {actionLabel && onAction ? (
        <TouchableOpacity style={styles.action} onPress={onAction} accessibilityRole="button">
          <Text style={styles.actionText}>{actionLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', paddingVertical: 36, paddingHorizontal: 24, gap: 8 },
  iconWrap: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  title: { fontSize: 16, fontWeight: '800', color: colors.textPrimary, textAlign: 'center' },
  message: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', lineHeight: 19 },
  action: { marginTop: 8, backgroundColor: colors.brandOrange, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 11 },
  actionText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});
