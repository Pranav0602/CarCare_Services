import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';

import { addressesApi } from '@/api/endpoints';
import { PersistedAddressForm } from '@/components/AddressForm';
import { Button } from '@/components/Button';
import { ErrorText } from '@/components/ErrorText';
import type { CustomerAddress } from '@/types';

export const ADDRESSES_QUERY_KEY = ['addresses'] as const;

export default function AddressesScreen() {
  const queryClient = useQueryClient();
  const { data: addresses, isLoading, error, refetch, isRefetching } = useQuery({
    queryKey: ADDRESSES_QUERY_KEY,
    queryFn: addressesApi.list,
  });
  const [editing, setEditing] = useState<CustomerAddress | null>(null);
  const [adding, setAdding] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const invalidate = useCallback(() => queryClient.invalidateQueries({ queryKey: ADDRESSES_QUERY_KEY }), [queryClient]);

  const onSetDefault = async (id: string) => {
    setActionError(null);
    try {
      await addressesApi.setDefault(id);
      await invalidate();
    } catch (err) {
      setActionError((err as Error)?.message || 'Could not set default');
    }
  };

  const onRemove = async (id: string) => {
    setActionError(null);
    try {
      await addressesApi.remove(id);
      await invalidate();
    } catch (err) {
      setActionError((err as Error)?.message || 'Could not remove address');
    }
  };

  const renderItem = ({ item }: { item: CustomerAddress }) => (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <Text style={styles.label}>{item.label}</Text>
        {item.isDefault ? <Text style={styles.defaultBadge}>Default</Text> : null}
      </View>
      <Text style={styles.addr}>{item.addressLine1}{item.addressLine2 ? `, ${item.addressLine2}` : ''}</Text>
      <Text style={styles.addr}>{[item.city, item.region, item.postalCode].filter(Boolean).join(', ')} {item.country}</Text>
      {item.deliveryInstructions ? <Text style={styles.instr}>{item.deliveryInstructions}</Text> : null}
      <View style={styles.row}>
        {!item.isDefault ? <Button title="Set default" variant="outline" onPress={() => void onSetDefault(item.id)} /> : null}
        <Button title="Edit" variant="outline" onPress={() => setEditing(item)} />
        <Button title="Remove" variant="danger" onPress={() => void onRemove(item.id)} />
      </View>
    </View>
  );

  if (adding || editing) {
    const e = editing;
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <PersistedAddressForm
          addressId={e?.id}
          submitLabel={e ? 'Save changes' : 'Save address'}
          defaults={
            e
              ? {
                  label: e.label,
                  recipientName: e.recipientName ?? undefined,
                  phone: e.phone ?? undefined,
                  addressLine1: e.addressLine1,
                  addressLine2: e.addressLine2 ?? undefined,
                  city: e.city,
                  region: e.region ?? undefined,
                  postalCode: e.postalCode ?? undefined,
                  country: e.country,
                  deliveryInstructions: e.deliveryInstructions ?? undefined,
                  isDefault: e.isDefault,
                }
              : { label: 'Home', country: 'IN' }
          }
          onSaved={async () => {
            setAdding(false);
            setEditing(null);
            await invalidate();
          }}
          onCancel={() => {
            setAdding(false);
            setEditing(null);
          }}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Text style={styles.title}>Saved addresses</Text>
        <TouchableOpacity onPress={() => setAdding(true)} accessibilityLabel="Add address">
          <Ionicons name="add-circle-outline" size={28} color="#FF5722" />
        </TouchableOpacity>
      </View>

      {error ? <ErrorText text={(error as Error)?.message || 'Could not load addresses'} /> : null}
      {actionError ? <ErrorText text={actionError} /> : null}

      {isLoading ? (
        <ActivityIndicator color="#FF5722" style={styles.loader} />
      ) : (
        <FlatList
          data={addresses ?? []}
          keyExtractor={(a) => a.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
          ListEmptyComponent={<Text style={styles.empty}>No saved addresses yet.</Text>}
          ListFooterComponent={<Button title="Add address" onPress={() => setAdding(true)} style={styles.addBtn} />}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F8FAFC' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  title: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  list: { paddingHorizontal: 16, paddingBottom: 24, gap: 12, paddingTop: 16 },
  card: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#F1F5F9', borderRadius: 16, padding: 16, gap: 4 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  defaultBadge: { fontSize: 10, fontWeight: '800', color: '#047857', backgroundColor: '#ECFDF5', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' },
  addr: { fontSize: 13, color: '#475569', lineHeight: 18 },
  instr: { fontSize: 12, color: '#94A3B8', fontStyle: 'italic' },
  row: { flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' },
  loader: { marginTop: 24 },
  empty: { textAlign: 'center', color: '#94A3B8', marginTop: 24 },
  addBtn: { marginTop: 8 },
});
