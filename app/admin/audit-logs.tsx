import { useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAdminAuditLogs } from '@/hooks/admin-queries';
import { colors, radius, cardShadow } from '@/theme';
import { EmptyState } from '@/components/EmptyState';
import { formatDateTime } from '@/utils/formatters';

export default function AdminAuditLogs() {
  const [entityType, setEntityType] = useState('');
  const [action, setAction] = useState('');
  const { data, isLoading, refetch, isRefetching } = useAdminAuditLogs({ entityType: entityType.trim() || undefined, action: action.trim() || undefined });

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>PLATFORM ADMIN</Text>
        <Text style={styles.title}>Audit Logs</Text>
        <Text style={styles.sub}>Immutable trail of admin interventions</Text>
      </View>
      <View style={styles.filterRow}>
        <TextInput style={styles.input} placeholder="Entity type (garage, user…)" placeholderTextColor={colors.textMuted} value={entityType} onChangeText={setEntityType} accessibilityLabel="Entity type filter" />
        <TextInput style={styles.input} placeholder="Action contains…" placeholderTextColor={colors.textMuted} value={action} onChangeText={setAction} accessibilityLabel="Action filter" />
      </View>
      {isLoading ? <ActivityIndicator color={colors.navy} style={{ marginTop: 40 }} /> : (
        <FlatList
          data={data ?? []}
          keyExtractor={(a: any) => a.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => { void refetch(); }} />}
          ListEmptyComponent={<EmptyState icon="list-outline" title="No audit entries" message="Admin actions will appear here chronologically." />}
          renderItem={({ item: a }: any) => (
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.action}>{a.action}</Text>
                <Text style={styles.muted}>{formatDateTime(a.createdAt)}</Text>
              </View>
              <Text style={styles.meta}>{a.entityType}{a.entityId ? ` • #${String(a.entityId).slice(0, 8)}` : ''}{a.actorRole ? ` • by ${a.actorRole}` : ''}</Text>
              {a.metadata ? <Text style={styles.meta} numberOfLines={2}>{JSON.stringify(a.metadata)}</Text> : null}
              {a.ipAddress ? <Text style={styles.meta}>IP {a.ipAddress}</Text> : null}
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: 16, paddingTop: 12, gap: 2 },
  eyebrow: { fontSize: 11, fontWeight: '800', color: colors.navy, letterSpacing: 0.8 },
  title: { fontSize: 24, fontWeight: '800', color: colors.textPrimary },
  sub: { fontSize: 13, color: colors.textSecondary },
  filterRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 12 },
  input: { flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 11, fontSize: 13, color: colors.textPrimary, backgroundColor: colors.surface },
  list: { padding: 16, gap: 10, paddingBottom: 28 },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 14, gap: 4, ...cardShadow },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  action: { fontSize: 14, fontWeight: '800', color: colors.navy },
  muted: { fontSize: 12, color: colors.textSecondary },
  meta: { fontSize: 12, color: colors.textSecondary },
});
