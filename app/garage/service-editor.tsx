import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { useCatalog, useMyGarages } from '@/hooks/garage-owner-queries';
import { garageServicesApi } from '@/api/endpoints';
import { colors, radius, cardShadow } from '@/theme';
import { Button } from '@/components/Button';

export default function ServiceEditor() {
  const params = useLocalSearchParams<{ garageId?: string; serviceId?: string; name?: string; basePrice?: string; estimatedDurationMins?: string }>();
  const { data: myGarages } = useMyGarages();
  const garageId = (typeof params.garageId === 'string' && params.garageId) || myGarages?.[0]?.id || '';
  const serviceId = typeof params.serviceId === 'string' ? params.serviceId : undefined;
  const { data: catalog } = useCatalog();
  const qc = useQueryClient();

  const [name, setName] = useState(typeof params.name === 'string' ? params.name : '');
  const [catalogId, setCatalogId] = useState<string | undefined>(undefined);
  const [basePrice, setBasePrice] = useState(typeof params.basePrice === 'string' ? params.basePrice : '');
  const [duration, setDuration] = useState(typeof params.estimatedDurationMins === 'string' ? params.estimatedDurationMins : '');
  const [available, setAvailable] = useState(true);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!garageId) { Alert.alert('No garage', 'Select a garage first.'); return; }
    if (!serviceId && !name.trim() && !catalogId) { Alert.alert('Name required', 'Pick a catalog service or type a name.'); return; }
    setBusy(true);
    try {
      if (serviceId) {
        await garageServicesApi.update(garageId, serviceId, {
          name: name.trim() || undefined,
          basePrice: basePrice ? Number(basePrice) : undefined,
          estimatedDurationMins: duration ? Number(duration) : undefined,
          isAvailable: available,
        });
      } else {
        const picked = catalog?.find((c: any) => c.id === catalogId);
        await garageServicesApi.create(garageId, {
          name: name.trim() || picked?.name || '',
          serviceId: catalogId,
          category: picked?.category ?? undefined,
          basePrice: basePrice ? Number(basePrice) : undefined,
          estimatedDurationMins: duration ? Number(duration) : undefined,
          isAvailable: available,
        });
      }
      void qc.invalidateQueries({ queryKey: ['garage-services', garageId] });
      router.back();
    } catch (err) {
      Alert.alert('Could not save service', (err as Error)?.message ?? 'Please try again.');
    } finally { setBusy(false); }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} accessibilityLabel="Back"><Ionicons name="arrow-back" size={18} color={colors.textPrimary} /></Pressable>
          <Text style={styles.title}>{serviceId ? 'Edit Service' : 'Add Service'}</Text>
        </View>

        {!serviceId && catalog?.length ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Pick from catalog</Text>
            {catalog.slice(0, 12).map((c: any) => (
              <Pressable key={c.id} onPress={() => { setCatalogId(c.id); setName(c.name); }} style={[styles.catalogRow, catalogId === c.id && styles.catalogRowActive]}>
                <Text style={styles.catalogName}>{c.name}</Text>
                <Text style={styles.muted}>{c.category ?? ''}</Text>
                {catalogId === c.id ? <Ionicons name="checkmark-circle" size={18} color={colors.brandBlue} /> : null}
              </Pressable>
            ))}
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.label}>Service name *</Text>
          <TextInput style={styles.input} placeholder="e.g. General Service" placeholderTextColor={colors.textMuted} value={name} onChangeText={setName} accessibilityLabel="Service name" />
          <View style={styles.row}>
            <View style={styles.flex}><Text style={styles.label}>Base price (₹)</Text><TextInput style={styles.input} keyboardType="decimal-pad" placeholder="1499" placeholderTextColor={colors.textMuted} value={basePrice} onChangeText={setBasePrice} accessibilityLabel="Base price" /></View>
            <View style={styles.flex}><Text style={styles.label}>Duration (mins)</Text><TextInput style={styles.input} keyboardType="number-pad" placeholder="60" placeholderTextColor={colors.textMuted} value={duration} onChangeText={setDuration} accessibilityLabel="Duration" /></View>
          </View>
          <View style={styles.rowBetween}><Text style={styles.labelInline}>Available for booking</Text><Switch value={available} onValueChange={setAvailable} trackColor={{ true: colors.brandBlue, false: colors.border }} /></View>
          <Button title={busy ? 'Saving…' : serviceId ? 'Save changes' : 'Add service'} loading={busy} onPress={() => { void save(); }} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', ...cardShadow },
  title: { fontSize: 20, fontWeight: '800', color: colors.textPrimary },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, gap: 12, ...cardShadow },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.textPrimary },
  catalogRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
  catalogRowActive: {},
  catalogName: { fontSize: 14, fontWeight: '700', color: colors.textPrimary, flex: 1 },
  muted: { fontSize: 12, color: colors.textSecondary },
  label: { fontSize: 12, fontWeight: '700', color: colors.textPrimary, marginBottom: 4 },
  labelInline: { fontSize: 14, fontWeight: '700', color: colors.textPrimary },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: colors.textPrimary, backgroundColor: colors.inputBackground },
  row: { flexDirection: 'row', gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
