import { useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BottomSheet } from './BottomSheet';
import { cartPriceFor, useCartStore, type PartsChoice } from '@/store/cart.store';
import type { RecommendedPackage } from '@/constants/prototype';
import { formatINR } from '@/utils/formatters';
import { colors, radius } from '@/theme';

interface PackageSheetProps {
  pkg: RecommendedPackage | null;
  onClose: () => void;
  /** Called after the package is added to / removed from the cart. */
  onCartChanged?: () => void;
}

/** Prototype package detail sheet with own-parts vs garage-parts choice. */
export function PackageSheet({ pkg, onClose, onCartChanged }: PackageSheetProps) {
  const toggleItem = useCartStore((s) => s.toggleItem);
  const inCart = useCartStore((s) => (pkg ? s.items.some((i) => i.id === pkg.id) : false));

  const [choice, setChoice] = useState<PartsChoice>('garage');
  const [note, setNote] = useState('');

  // Reset the draft when a different package is opened (render-phase adjust).
  const [prevPkgId, setPrevPkgId] = useState(pkg?.id);
  if (pkg && pkg.id !== prevPkgId) {
    setPrevPkgId(pkg.id);
    setChoice('garage');
    setNote('');
  }

  if (!pkg) return null;
  const activePrice = cartPriceFor(pkg, choice);

  const onToggleCart = () => {
    toggleItem(pkg, choice, note);
    onCartChanged?.();
    onClose();
  };

  return (
    <BottomSheet visible={!!pkg} onClose={onClose}>
      <View style={styles.container}>
        <View>
          <Text style={styles.tag}>{pkg.tag}</Text>
          <Text style={styles.title}>{pkg.title}</Text>
          <Text style={styles.subtitle}>
            {pkg.subtitle} • {pkg.duration} • {pkg.warranty}
          </Text>
        </View>

        {pkg.requiresParts ? (
          <View style={styles.partsSection}>
            <View style={styles.partsHeader}>
              <Text style={styles.partsQuestion}>Do you have your own parts?</Text>
              <Text style={styles.partsBadge}>Parts Required</Text>
            </View>

            <TouchableOpacity
              style={[styles.radioCard, choice === 'own' && styles.radioCardActive]}
              onPress={() => setChoice('own')}
              accessibilityRole="button"
              accessibilityState={{ selected: choice === 'own' }}
            >
              <View style={styles.radioRow}>
                <View style={styles.radioOuterRow}>
                  <View style={[styles.radioOuter, choice === 'own' && styles.radioOuterActive]}>
                    {choice === 'own' ? <View style={styles.radioInner} /> : null}
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.radioTitle}>I have my own parts</Text>
                    <Text style={styles.radioDesc}>Labor-only price. Mechanic will verify compatibility on arrival.</Text>
                  </View>
                </View>
                <Text style={styles.freeParts}>₹0 Parts</Text>
              </View>
              {choice === 'own' ? (
                <TextInput
                  style={styles.noteInput}
                  value={note}
                  onChangeText={setNote}
                  placeholder="Optional: Brand / part notes (e.g. Motul 5W30)"
                  placeholderTextColor={colors.textMuted}
                  accessibilityLabel="Parts brand or notes"
                />
              ) : null}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.radioCard, choice === 'garage' && styles.radioCardActive]}
              onPress={() => setChoice('garage')}
              accessibilityRole="button"
              accessibilityState={{ selected: choice === 'garage' }}
            >
              <View style={styles.radioRow}>
                <View style={styles.radioOuterRow}>
                  <View style={[styles.radioOuter, choice === 'garage' && styles.radioOuterActive]}>
                    {choice === 'garage' ? <View style={styles.radioInner} /> : null}
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.radioTitle}>Garage will bring genuine parts</Text>
                    <Text style={styles.radioDesc}>{pkg.partsLabel}</Text>
                  </View>
                </View>
                <Text style={styles.partsPrice}>+{formatINR(pkg.partsCost)}</Text>
              </View>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.noPartsBanner}>
            <Ionicons name="checkmark-circle" size={16} color={colors.success} />
            <Text style={styles.noPartsText}>No new parts required for this service</Text>
          </View>
        )}

        <View style={styles.includedBox}>
          <Text style={styles.includedTitle}>What&apos;s Included</Text>
          {pkg.points.map((pt) => (
            <View key={pt} style={styles.pointRow}>
              <Ionicons name="checkmark" size={14} color={colors.success} />
              <Text style={styles.pointText}>{pt}</Text>
            </View>
          ))}
        </View>

        <View style={styles.footer}>
          <View>
            <Text style={styles.totalLabel}>{pkg.requiresParts && choice === 'own' ? 'Labor-Only Total' : 'Total Price'}</Text>
            <View style={styles.priceRow}>
              <Text style={styles.price}>{formatINR(activePrice)}</Text>
              <Text style={styles.originalPrice}>{formatINR(pkg.originalPrice)}</Text>
            </View>
          </View>
          <TouchableOpacity
            style={[styles.cta, inCart && styles.ctaRemove]}
            onPress={onToggleCart}
            activeOpacity={0.88}
            accessibilityRole="button"
          >
            <Text style={styles.ctaLabel}>{inCart ? 'Remove from Cart' : 'Add to Cart'}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  container: { gap: 16 },
  flex: { flex: 1 },
  tag: {
    alignSelf: 'flex-start',
    backgroundColor: colors.brandOrangeSoft,
    color: colors.brandOrangeDark,
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    overflow: 'hidden',
    marginBottom: 6,
  },
  title: { fontSize: 18, fontWeight: '800', color: colors.textPrimary },
  subtitle: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  partsSection: { gap: 10 },
  partsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  partsQuestion: { fontSize: 12, fontWeight: '800', color: colors.textPrimary },
  partsBadge: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.brandOrangeDark,
    backgroundColor: colors.brandOrangeSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },
  radioCard: { borderWidth: 2, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 14, backgroundColor: colors.surface },
  radioCardActive: { borderColor: colors.brandOrange, backgroundColor: '#FFF8F4' },
  radioRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  radioOuterRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, flex: 1 },
  radioOuter: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: colors.border,
    marginTop: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterActive: { borderColor: colors.brandOrange },
  radioInner: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brandOrange },
  radioTitle: { fontSize: 12, fontWeight: '800', color: colors.textPrimary },
  radioDesc: { fontSize: 11, color: colors.textSecondary, marginTop: 2, lineHeight: 15 },
  freeParts: { fontSize: 12, fontWeight: '800', color: colors.success },
  partsPrice: { fontSize: 12, fontWeight: '800', color: colors.textPrimary },
  noteInput: {
    marginTop: 10,
    marginLeft: 26,
    borderWidth: 1,
    borderColor: '#FED7AA',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 11,
    color: colors.textPrimary,
  },
  noPartsBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.successSoft,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  noPartsText: { fontSize: 11, fontWeight: '600', color: '#047857' },
  includedBox: { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.borderLight, borderRadius: radius.lg, padding: 14, gap: 8 },
  includedTitle: { fontSize: 12, fontWeight: '700', color: colors.textPrimary },
  pointRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pointText: { fontSize: 12, color: '#475569', flex: 1 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 4 },
  totalLabel: { fontSize: 10, color: colors.textMuted, fontWeight: '600' },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 2 },
  price: { fontSize: 18, fontWeight: '800', color: colors.textPrimary },
  originalPrice: { fontSize: 12, color: colors.textMuted, textDecorationLine: 'line-through' },
  cta: { backgroundColor: colors.brandOrange, borderRadius: radius.lg, paddingHorizontal: 24, paddingVertical: 12 },
  ctaRemove: { backgroundColor: colors.navy },
  ctaLabel: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
