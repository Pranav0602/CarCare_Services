import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { quotesApi, serviceRequestsApi } from '@/api/endpoints';
import { colors, radius, cardShadow } from '@/theme';
import { Button } from '@/components/Button';
import { formatMoney } from '@/utils/formatters';

interface LineItem { description: string; qty: string; unitPrice: string; }

export default function QuoteBuilder() {
  const params = useLocalSearchParams<{ id?: string }>();
  const requestId = typeof params.id === 'string' ? params.id : '';
  const qc = useQueryClient();
  const { data: quotes, isLoading } = useQuery({ queryKey: ['service-requests', requestId, 'quotes'], queryFn: () => quotesApi.getByRequest(requestId), enabled: !!requestId });
  const existing = quotes?.[0];
  const [items, setItems] = useState<LineItem[]>([{ description: '', qty: '1', unitPrice: '' }]);
  const [tax, setTax] = useState('0');
  const [notes, setNotes] = useState('');
  const [validDays, setValidDays] = useState('7');
  const [busy, setBusy] = useState(false);
  const [seeded, setSeeded] = useState(false);

  /* eslint-disable react-hooks/set-state-in-effect -- seed editable line items from the existing quote once loaded */
  useEffect(() => {
    if (existing && !seeded) {
      setItems((existing.items ?? []).map((i: any) => ({ description: i.description, qty: String(i.qty ?? 1), unitPrice: String(i.unit_price ?? 0) })));
      setTax(String(existing.tax ?? 0));
      setNotes(existing.notes ?? '');
      setSeeded(true);
    }
  }, [existing, seeded]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const subtotal = useMemo(() => items.reduce((s, i) => s + Math.max(1, Math.round(Number(i.qty) || 1)) * (Number(i.unitPrice) || 0), 0), [items]);
  const total = subtotal + (Number(tax) || 0);

  const updateItem = (idx: number, patch: Partial<LineItem>) => setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  const addItem = () => setItems((prev) => [...prev, { description: '', qty: '1', unitPrice: '' }]);
  const removeItem = (idx: number) => setItems((prev) => prev.filter((_, i) => i !== idx));

  const submit = async () => {
    const clean = items.filter((i) => i.description.trim()).map((i) => ({ description: i.description.trim(), qty: Math.max(1, Math.round(Number(i.qty) || 1)), unitPrice: Number(i.unitPrice) || 0 }));
    if (!clean.length) { Alert.alert('Add an item', 'Add at least one quote line item.'); return; }
    const days = Math.max(1, Number(validDays) || 7);
    const validUntil = new Date(Date.now() + days * 86400000).toISOString();
    setBusy(true);
    try {
      if (existing?.status === 'PENDING') {
        await quotesApi.update(existing.id, { items: clean, tax: Number(tax) || 0, notes: notes.trim() || undefined, validUntil });
      } else {
        await serviceRequestsApi.sendQuote(requestId, { items: clean, tax: Number(tax) || 0, notes: notes.trim() || undefined, validUntil });
      }
      void qc.invalidateQueries({ queryKey: ['service-requests', requestId, 'quotes'] });
      void qc.invalidateQueries({ queryKey: ['service-requests', requestId] });
      void qc.invalidateQueries({ queryKey: ['garage-jobs'] });
      Alert.alert(existing ? 'Revised quote sent' : 'Quote sent', 'The customer will see the updated total right away.');
      router.back();
    } catch (err) {
      Alert.alert('Could not send quote', (err as Error)?.message ?? 'Please try again.');
    } finally { setBusy(false); }
  };

  if (isLoading) return <SafeAreaView style={styles.safe}><ActivityIndicator color={colors.brandBlue} style={{ marginTop: 60 }} /></SafeAreaView>;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.headerRow}>
          <Pressable onPress={() => router.back()} style={styles.backBtn} accessibilityLabel="Back"><Ionicons name="arrow-back" size={18} color={colors.textPrimary} /></Pressable>
          <Text style={styles.title}>{existing ? 'Revise Quote' : 'Send Quote'}</Text>
          {existing?.revisionCount ? <Text style={styles.revBadge}>Rev {existing.revisionCount + 1}</Text> : null}
        </View>

        {items.map((item, idx) => (
          <View key={idx} style={styles.itemCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.itemTitle}>Item {idx + 1}</Text>
              {items.length > 1 ? <Pressable onPress={() => removeItem(idx)} accessibilityLabel="Remove item"><Ionicons name="trash-outline" size={18} color={colors.danger} /></Pressable> : null}
            </View>
            <TextInput style={styles.input} placeholder="Description (e.g. Oil + filter)" placeholderTextColor={colors.textMuted} value={item.description} onChangeText={(v) => updateItem(idx, { description: v })} accessibilityLabel="Item description" />
            <View style={styles.row}>
              <View style={styles.flex}><Text style={styles.label}>Qty</Text><TextInput style={styles.input} keyboardType="number-pad" value={item.qty} onChangeText={(v) => updateItem(idx, { qty: v })} accessibilityLabel="Quantity" /></View>
              <View style={styles.flex}><Text style={styles.label}>Unit price (₹)</Text><TextInput style={styles.input} keyboardType="decimal-pad" placeholder="0" placeholderTextColor={colors.textMuted} value={item.unitPrice} onChangeText={(v) => updateItem(idx, { unitPrice: v })} accessibilityLabel="Unit price" /></View>
              <View style={styles.flex}><Text style={styles.label}>Line total</Text><Text style={styles.lineTotal}>{formatMoney(Math.max(1, Math.round(Number(item.qty) || 1)) * (Number(item.unitPrice) || 0))}</Text></View>
            </View>
          </View>
        ))}

        <Pressable style={styles.addLine} onPress={addItem} accessibilityLabel="Add line item">
          <Ionicons name="add-circle-outline" size={18} color={colors.brandBlue} /><Text style={styles.addLineText}>Add line item</Text>
        </Pressable>

        <View style={styles.card}>
          <View style={styles.row}>
            <View style={styles.flex}><Text style={styles.label}>Tax (₹)</Text><TextInput style={styles.input} keyboardType="decimal-pad" value={tax} onChangeText={setTax} accessibilityLabel="Tax" /></View>
            <View style={styles.flex}><Text style={styles.label}>Valid for (days)</Text><TextInput style={styles.input} keyboardType="number-pad" value={validDays} onChangeText={setValidDays} accessibilityLabel="Validity days" /></View>
          </View>
          <Text style={styles.label}>Notes for customer</Text>
          <TextInput style={[styles.input, styles.notes]} placeholder="Warranty, parts brand, timeline…" placeholderTextColor={colors.textMuted} value={notes} onChangeText={setNotes} multiline accessibilityLabel="Quote notes" />
          <View style={styles.rowBetween}><Text style={styles.muted}>Subtotal</Text><Text style={styles.mutedValue}>{formatMoney(subtotal)}</Text></View>
          <View style={styles.rowBetween}><Text style={styles.muted}>Tax</Text><Text style={styles.mutedValue}>{formatMoney(Number(tax) || 0)}</Text></View>
          <View style={[styles.rowBetween, styles.grandRow]}><Text style={styles.grandLabel}>Grand total</Text><Text style={styles.grandValue}>{formatMoney(total)}</Text></View>
          <Text style={styles.hint}>Totals are recalculated on the server. The customer gets a push notification with the new total.</Text>
        </View>

        <Button title={busy ? 'Sending…' : existing ? 'Send Revised Quote' : 'Send Quote'} loading={busy} onPress={() => { void submit(); }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: { padding: 16, gap: 12, paddingBottom: 36 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', ...cardShadow },
  title: { fontSize: 20, fontWeight: '800', color: colors.textPrimary, flex: 1 },
  revBadge: { fontSize: 12, fontWeight: '800', color: colors.brandBlue, backgroundColor: colors.brandBlueSoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, overflow: 'hidden' },
  itemCard: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 14, gap: 10, ...cardShadow },
  itemTitle: { fontSize: 13, fontWeight: '800', color: colors.textPrimary },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-end' },
  label: { fontSize: 12, fontWeight: '700', color: colors.textSecondary, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 11, fontSize: 14, color: colors.textPrimary, backgroundColor: colors.inputBackground },
  notes: { minHeight: 64, textAlignVertical: 'top' },
  lineTotal: { fontSize: 15, fontWeight: '800', color: colors.textPrimary, paddingVertical: 11 },
  addLine: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start' },
  addLineText: { fontSize: 14, fontWeight: '800', color: colors.brandBlue },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 16, gap: 10, ...cardShadow },
  muted: { fontSize: 14, color: colors.textSecondary },
  mutedValue: { fontSize: 14, fontWeight: '700', color: colors.textPrimary },
  grandRow: { borderTopWidth: 1, borderTopColor: colors.borderLight, paddingTop: 10, marginTop: 2 },
  grandLabel: { fontSize: 15, fontWeight: '800', color: colors.textPrimary },
  grandValue: { fontSize: 18, fontWeight: '800', color: colors.brandBlue },
  hint: { fontSize: 12, color: colors.textMuted, lineHeight: 17 },
});
