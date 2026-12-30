import { StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '@/theme';

const STYLES: Record<string, { bg: string; fg: string }> = {
  PENDING: { bg: colors.warningSoft, fg: colors.warning },
  QUOTED: { bg: colors.brandBlueSoft, fg: colors.brandBlue },
  ACCEPTED: { bg: colors.brandBlueSoft, fg: colors.brandBlue },
  IN_PROGRESS: { bg: colors.brandOrangeSoft, fg: colors.brandOrangeDark },
  READY: { bg: colors.successSoft, fg: colors.success },
  COMPLETED: { bg: colors.successSoft, fg: colors.success },
  CANCELLED: { bg: colors.dangerSoft, fg: colors.danger },
  APPROVED: { bg: colors.successSoft, fg: colors.success },
  REJECTED: { bg: colors.dangerSoft, fg: colors.danger },
  SUSPENDED: { bg: colors.dangerSoft, fg: colors.danger },
  ACTIVE: { bg: colors.successSoft, fg: colors.success },
  UNSETTLED: { bg: colors.warningSoft, fg: colors.warning },
  PAID: { bg: colors.successSoft, fg: colors.success },
  HELD: { bg: colors.dangerSoft, fg: colors.danger },
};

export function StatusBadge({ status, label }: { status?: string | null; label?: string }) {
  const key = (status ?? '').toUpperCase();
  const s = STYLES[key] ?? { bg: colors.surfaceMuted, fg: colors.textSecondary };
  return (
    <View style={[styles.badge, { backgroundColor: s.bg }]} accessibilityLabel={label ?? key}>
      <Text style={[styles.text, { color: s.fg }]}>{label ?? key.replace(/_/g, ' ')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  text: { fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4 },
});
