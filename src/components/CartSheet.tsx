import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { BottomSheet } from './BottomSheet';
import { useCartStore } from '@/store/cart.store';
import { formatINR } from '@/utils/formatters';
import { colors, radius } from '@/theme';

interface CartSheetProps {
  visible: boolean;
  onClose: () => void;
  /** Real-app hand-off: book the cart as a package request with the nearest garage. */
  onConfirm: () => void;
  confirming?: boolean;
}

/** Prototype service-cart sheet; confirming hands off to the real booking flow. */
export function CartSheet({ visible, onClose, onConfirm, confirming }: CartSheetProps) {
  const items = useCartStore((s) => s.items);
  const removeItem = useCartStore((s) => s.removeItem);
  const total = items.reduce((sum, i) => sum + i.price, 0);

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <View style={styles.container}>
        <Text style={styles.title}>Your Service Cart</Text>
        {items.length === 0 ? (
          <Text style={styles.empty}>Your cart is empty.</Text>
        ) : (
          items.map((item) => (
            <View key={item.id} style={styles.row}>
              <View style={styles.flex}>
                <Text style={styles.itemTitle}>{item.title}</Text>
                <Text style={styles.itemMeta}>
                  {formatINR(item.price)}
                  {item.partsChoice === 'own' ? ' • Own Parts' : item.partsChoice === 'garage' ? ' • Incl. OEM Parts' : ''}
                  {item.partsNote ? ` • ${item.partsNote}` : ''}
                </Text>
              </View>
              <TouchableOpacity onPress={() => removeItem(item.id)} accessibilityLabel={`Remove ${item.title}`}>
                <Text style={styles.remove}>Remove</Text>
              </TouchableOpacity>
            </View>
          ))
        )}
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total Payable</Text>
          <Text style={styles.total}>{formatINR(total)}</Text>
        </View>
        <TouchableOpacity
          style={[styles.cta, (!items.length || confirming) && styles.ctaDisabled]}
          onPress={onConfirm}
          disabled={!items.length || confirming}
          activeOpacity={0.88}
          accessibilityRole="button"
        >
          <Text style={styles.ctaLabel}>{confirming ? 'Booking…' : 'Confirm Booking'}</Text>
        </TouchableOpacity>
        <Text style={styles.hint}>You&apos;ll review the request with the nearest garage before it is sent.</Text>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  flex: { flex: 1 },
  title: { fontSize: 16, fontWeight: '800', color: colors.textPrimary },
  empty: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', paddingVertical: 12 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 12, backgroundColor: colors.background, borderRadius: radius.lg },
  itemTitle: { fontSize: 12, fontWeight: '700', color: colors.textPrimary },
  itemMeta: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  remove: { fontSize: 12, fontWeight: '700', color: '#F43F5E' },
  totalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.borderLight },
  totalLabel: { fontSize: 12, fontWeight: '700', color: '#475569' },
  total: { fontSize: 18, fontWeight: '800', color: colors.textPrimary },
  cta: { backgroundColor: colors.brandOrange, borderRadius: radius.lg, paddingVertical: 14, alignItems: 'center' },
  ctaDisabled: { opacity: 0.45 },
  ctaLabel: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  hint: { fontSize: 11, color: colors.textMuted, textAlign: 'center' },
});
