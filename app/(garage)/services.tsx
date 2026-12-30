import { useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useMyGarages, useGarageServices } from '@/hooks/garage-owner-queries';
import { garageServicesApi } from '@/api/endpoints';
import { useQueryClient } from '@tanstack/react-query';
import { colors, radius, cardShadow } from '@/theme';
import { EmptyState } from '@/components/EmptyState';
import { formatMoney } from '@/utils/formatters';

export default function GarageServicesTab() {
  const { data: myGarages } = useMyGarages();
  const garage = myGarages?.find((g) => g.verificationStatus === 'APPROVED' || g.isVerified) ?? myGarages?.[0];
  const garageId = garage?.id;
  const { data: services, isLoading, refetch, isRefetching } = useGarageServices(garageId);
  const qc = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);

  const toggle = async (serviceId: string, current: boolean) => {
    if (!garageId) return;
    setBusyId(serviceId);
    try {
      await garageServicesApi.update(garageId, serviceId, { isAvailable: !current });
      void qc.invalidateQueries({ queryKey: ['garage-services', garageId] });
    } catch (err) {
      Alert.alert('Could not update', (err as Error)?.message ?? 'Please try again.');
    } finally { setBusyId(null); }
  };

  const remove = (serviceId: string, name?: string) => {
    if (!garageId) return;
    Alert.alert('Remove service', `Remove ${name ?? 'this service'} from your garage?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => { void garageServicesApi.remove(garageId, serviceId).then(() => qc.invalidateQueries({ queryKey: ['garage-services', garageId] })); } },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>GARAGE PARTNER</Text>
          <Text style={styles.title}>Services</Text>
          <Text style={styles.sub}>{garage?.name ?? 'Your garage'}</Text>
        </View>
        <Pressable style={styles.addBtn} onPress={() => router.push({ pathname: '/garage/service-editor', params: garageId ? { garageId } : undefined })} accessibilityLabel="Add service">
          <Ionicons name="add" size={20} color="#FFFFFF" /><Text style={styles.addBtnText}>Add</Text>
        </Pressable>
      </View>
      {isLoading ? <ActivityIndicator color={colors.brandBlue} style={{ marginTop: 40 }} /> : (
        <FlatList
          data={services ?? []}
          keyExtractor={(s: any) => s.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => { void refetch(); }} />}
          ListEmptyComponent={<EmptyState icon="pricetag-outline" title="No services yet" message="Add serviced packages customers can book at your garage." actionLabel="Add service" onAction={() => router.push({ pathname: '/garage/service-editor', params: garageId ? { garageId } : undefined })} />}
          renderItem={({ item: s }: any) => (
            <View style={styles.card}>
              <View style={styles.flex}>
                <Text style={styles.name}>{s.name}</Text>
                <Text style={styles.meta}>{s.category ?? 'General'} • {s.estimatedDurationMins ? `${s.estimatedDurationMins} mins` : 'Duration n/a'}</Text>
                <Text style={styles.price}>{s.basePrice ? formatMoney(s.basePrice) : 'Price on quote'}</Text>
              </View>
              <View style={styles.col}>
                <Switch value={s.isAvailable} onValueChange={() => { void toggle(s.serviceId, s.isAvailable); }} disabled={busyId === s.serviceId} trackColor={{ true: colors.brandBlue, false: colors.border }} accessibilityLabel={`Toggle ${s.name}`} />
                <View style={styles.iconRow}>
                  <Pressable onPress={() => router.push({ pathname: '/garage/service-editor', params: { garageId, serviceId: s.serviceId, name: s.name, basePrice: s.basePrice ?? '', estimatedDurationMins: String(s.estimatedDurationMins ?? '') } })} accessibilityLabel="Edit service"><Ionicons name="create-outline" size={20} color={colors.brandBlue} /></Pressable>
                  <Pressable onPress={() => remove(s.serviceId, s.name)} accessibilityLabel="Delete service"><Ionicons name="trash-outline" size={20} color={colors.danger} /></Pressable>
                </View>
              </View>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingTop: 12 },
  eyebrow: { fontSize: 11, fontWeight: '800', color: colors.brandBlue, letterSpacing: 0.8 },
  title: { fontSize: 24, fontWeight: '800', color: colors.textPrimary },
  sub: { fontSize: 13, color: colors.textSecondary },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.brandBlue, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 10 },
  addBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  list: { padding: 16, gap: 12, paddingBottom: 28 },
  card: { flexDirection: 'row', gap: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, ...cardShadow },
  name: { fontSize: 15, fontWeight: '800', color: colors.textPrimary },
  meta: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  price: { fontSize: 14, fontWeight: '800', color: colors.brandBlue, marginTop: 6 },
  col: { alignItems: 'flex-end', gap: 10 },
  iconRow: { flexDirection: 'row', gap: 14 },
});
