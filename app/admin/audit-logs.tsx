import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useAdminAuditLogs } from '@/hooks/admin-queries';
import { colors, radius, cardShadow } from '@/theme';
import { EmptyState } from '@/components/EmptyState';
import { formatDateTime } from '@/utils/formatters';

const ENTITY_TYPES = [
  { key: undefined as string | undefined, label: 'All' },
  { key: 'garage', label: 'Garages' },
  { key: 'user', label: 'Users' },
  { key: 'service_request', label: 'Bookings' },
  { key: 'services_catalog', label: 'Catalog' },
  { key: 'review', label: 'Reviews' },
  { key: 'platform_settings', label: 'Settings' },
];

function entityRoute(entityType?: string, entityId?: string): string | null {
  if (!entityId) return null;
  if (entityType === 'garage') return `/admin/garage/${entityId}`;
  if (entityType === 'user') return `/admin/user/${entityId}`;
  if (entityType === 'service_request') return `/admin/request/${entityId}`;
  return null;
}

export default function AdminAuditLogs() {
  const [entityType, setEntityType] = useState<string | undefined>(undefined);
  const [action, setAction] = useState('');
  const [debouncedAction, setDebouncedAction] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setDebouncedAction(action.trim()), 300);
    return () => clearTimeout(t);
  }, [action]);

  const { data, isLoading, refetch, isRefetching } = useAdminAuditLogs({ entityType, action: debouncedAction || undefined });

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.headerRow}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} accessibilityLabel="Back"><Ionicons name="arrow-back" size={18} color={colors.textPrimary} /></Pressable>
        <View>
          <Text style={styles.eyebrow}>PLATFORM ADMIN</Text>
          <Text style={styles.title}>Audit Logs</Text>
          <Text style={styles.sub}>Immutable trail of admin interventions</Text>
        </View>
      </View>
      <View style={styles.chipRow}>
        {ENTITY_TYPES.map((f) => (
          <Pressable key={f.label} onPress={() => setEntityType(f.key)} style={[styles.chip, entityType === f.key && styles.chipActive]} accessibilityRole="tab" accessibilityState={{ selected: entityType === f.key }}>
            <Text style={[styles.chipText, entityType === f.key && styles.chipTextActive]}>{f.label}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.filterRow}>
        <TextInput style={styles.input} placeholder="Action contains… (e.g. garage.approve)" placeholderTextColor={colors.textMuted} value={action} onChangeText={setAction} accessibilityLabel="Action filter" />
      </View>
      {isLoading ? <ActivityIndicator color={colors.navy} style={{ marginTop: 40 }} /> : (
        <FlatList
          data={data ?? []}
          keyExtractor={(a: any) => a.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => { void refetch(); }} />}
          ListEmptyComponent={<EmptyState icon="list-outline" title="No audit entries" message="Admin actions will appear here chronologically." />}
          renderItem={({ item: a }: any) => {
            const route = entityRoute(a.entityType, a.entityId);
            const content = (
              <>
                <View style={styles.rowBetween}>
                  <Text style={styles.action}>{a.action}</Text>
                  <Text style={styles.muted}>{formatDateTime(a.createdAt)}</Text>
                </View>
                <Text style={styles.meta}>
                  {a.entityType}{a.entityId ? ` • #${String(a.entityId).slice(0, 8)}` : ''}{a.actorRole ? ` • by ${a.actorRole}` : ''}
                  {route ? ' ›' : ''}
                </Text>
                {a.metadata ? <Text style={styles.meta} numberOfLines={2}>{JSON.stringify(a.metadata)}</Text> : null}
                {a.ipAddress ? <Text style={styles.meta}>IP {a.ipAddress}</Text> : null}
              </>
            );
            return route ? (
              <Pressable style={styles.card} onPress={() => router.push(route as never)} accessibilityRole="button" accessibilityLabel={`Open ${a.entityType} ${a.entityId}`}>
                {content}
              </Pressable>
            ) : (
              <View style={styles.card}>{content}</View>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 12 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', ...cardShadow },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, paddingTop: 12 },
  chip: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 7 },
  chipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { fontSize: 12, fontWeight: '800', color: colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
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
