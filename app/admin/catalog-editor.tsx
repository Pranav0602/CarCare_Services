import { useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { garageServicesApi } from '@/api/endpoints';
import { useAdminMutations } from '@/hooks/admin-queries';
import { colors, radius, cardShadow } from '@/theme';
import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';

export default function CatalogEditor() {
  const mutations = useAdminMutations();
  const { data: catalog, isLoading, refetch, isRefetching } = useQuery({ queryKey: ['services-catalog'], queryFn: () => garageServicesApi.catalog() });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [description, setDescription] = useState('');
  const [iconUrl, setIconUrl] = useState('');
  const [busy, setBusy] = useState(false);

  const clearForm = () => { setEditingId(null); setName(''); setCategory(''); setDescription(''); setIconUrl(''); };

  const save = async () => {
    if (!name.trim()) { Alert.alert('Name required', 'Enter a service name.'); return; }
    setBusy(true);
    try {
      const dto = { name: name.trim(), category: category.trim() || undefined, description: description.trim() || undefined, iconUrl: iconUrl.trim() || undefined };
      if (editingId) await mutations.updateCatalog.mutateAsync({ id: editingId, dto });
      else await mutations.createCatalog.mutateAsync(dto);
      clearForm();
      void refetch();
    } catch (err) {
      Alert.alert('Could not save', (err as Error)?.message ?? 'Please try again.');
    } finally { setBusy(false); }
  };

  const remove = (id: string, label: string) => {
    Alert.alert('Delete service type', `Delete "${label}"? This fails if garages still reference it.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { void mutations.deleteCatalog.mutateAsync(id).then(() => refetch()).catch((e) => Alert.alert('Could not delete', (e as Error)?.message ?? 'It may be in use by garages.')); } },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.headerRow}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} accessibilityLabel="Back"><Ionicons name="arrow-back" size={18} color={colors.textPrimary} /></Pressable>
        <Text style={styles.title}>Service Catalog</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>{editingId ? 'Edit service type' : 'New service type'}</Text>
        <TextInput style={styles.input} placeholder="Name (e.g. Wheel Alignment)" placeholderTextColor={colors.textMuted} value={name} onChangeText={setName} accessibilityLabel="Catalog name" />
        <TextInput style={styles.input} placeholder="Category (e.g. Maintenance)" placeholderTextColor={colors.textMuted} value={category} onChangeText={setCategory} accessibilityLabel="Catalog category" />
        <TextInput style={styles.input} placeholder="Description (optional)" placeholderTextColor={colors.textMuted} value={description} onChangeText={setDescription} accessibilityLabel="Catalog description" />
        <TextInput style={styles.input} placeholder="Icon URL (optional, https://…)" placeholderTextColor={colors.textMuted} autoCapitalize="none" value={iconUrl} onChangeText={setIconUrl} accessibilityLabel="Catalog icon URL" />
        <View style={styles.row}>
          <View style={styles.flex}><Button title={busy ? 'Saving…' : editingId ? 'Save changes' : 'Add service'} loading={busy} onPress={() => { void save(); }} /></View>
          {editingId ? <View style={styles.flex}><Button title="Cancel edit" variant="outline" onPress={clearForm} /></View> : null}
        </View>
      </View>

      {isLoading ? <ActivityIndicator color={colors.navy} style={{ marginTop: 30 }} /> : (
        <FlatList
          data={catalog ?? []}
          keyExtractor={(c: any) => c.id}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => { void refetch(); }} />}
          ListEmptyComponent={<EmptyState icon="pricetag-outline" title="Catalog is empty" message="Add the first master service type above." />}
          renderItem={({ item: c }: any) => (
            <View style={styles.rowCard}>
              <View style={styles.flex}>
                <Text style={styles.name}>{c.name}</Text>
                <Text style={styles.muted}>{c.category ?? 'General'}{c.description ? ` • ${c.description}` : ''}</Text>
              </View>
              <Pressable onPress={() => { setEditingId(c.id); setName(c.name); setCategory(c.category ?? ''); setDescription(c.description ?? ''); setIconUrl((c as any).iconUrl ?? ''); }} accessibilityLabel="Edit"><Ionicons name="create-outline" size={20} color={colors.navy} /></Pressable>
              <Pressable onPress={() => remove(c.id, c.name)} accessibilityLabel="Delete"><Ionicons name="trash-outline" size={20} color={colors.danger} /></Pressable>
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
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 12 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', ...cardShadow },
  title: { fontSize: 20, fontWeight: '800', color: colors.textPrimary },
  card: { marginHorizontal: 16, marginTop: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, gap: 10, ...cardShadow },
  cardTitle: { fontSize: 15, fontWeight: '800', color: colors.textPrimary },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: colors.textPrimary, backgroundColor: colors.inputBackground },
  row: { flexDirection: 'row', gap: 10 },
  list: { padding: 16, gap: 10, paddingBottom: 28 },
  rowCard: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 14, ...cardShadow },
  name: { fontSize: 15, fontWeight: '800', color: colors.textPrimary },
  muted: { fontSize: 12, color: colors.textSecondary },
});
