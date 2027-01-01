import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { formatMoney } from '@/utils/formatters';
import type { Quote, ServiceRequest } from '@/types';

interface QuoteReviewProps {
  quote: Quote;
  request: ServiceRequest;
  onApprove: () => void;
  onReject: () => void;
  onNegotiate: () => void;
  onContactMechanic: () => void;
  hasMessages?: boolean;
  /** Which action is currently in flight (disables all actions). */
  busyAction?: 'approve' | 'reject' | 'propose' | null;
}

export function QuoteReview({ quote, request, onApprove, onReject, onNegotiate, onContactMechanic, hasMessages, busyAction }: QuoteReviewProps) {
  const busy = busyAction != null;
  const total = quote.items.reduce((sum, item) => sum + Number(item.unit_price ?? 0) * (item.qty ?? 1), 0);
  const grandTotal = quote.total != null ? Number(quote.total) : total + Number(quote.tax ?? 0);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Estimated Quote — {request.garageName ?? 'Garage'}</Text>
      <View style={styles.items}>
        {quote.items.map((item, index) => (
          <View key={index} style={styles.itemRow}>
            <Text style={styles.itemDesc}>{item.description}</Text>
            <Text style={styles.itemPrice}>×{item.qty} @ {formatMoney(item.unit_price)}</Text>
          </View>
        ))}
      </View>
      <View style={styles.totalRow}>
        <Text style={styles.totalLabel}>Subtotal</Text>
        <Text style={styles.totalValue}>{formatMoney(total)}</Text>
      </View>
      {quote.tax ? (
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Tax</Text>
          <Text style={styles.totalValue}>{formatMoney(quote.tax)}</Text>
        </View>
      ) : null}
      <View style={styles.totalRow}>
        <Text style={styles.grandTotalLabel}>Total</Text>
        <Text style={styles.grandTotalValue}>{formatMoney(grandTotal)}</Text>
      </View>

      <View style={styles.actions}>
        <TouchableOpacity style={[styles.approveButton, busy && styles.buttonDisabled]} onPress={onApprove} disabled={busy} accessibilityRole="button">
          <Text style={styles.approveLabel}>{busyAction === 'approve' ? 'Approving…' : 'Approve Quote'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.outlineButton, styles.rejectButton, busy && styles.buttonDisabled]} onPress={onReject} disabled={busy} accessibilityRole="button">
          <Text style={[styles.outlineLabel, styles.rejectLabel]}>{busyAction === 'reject' ? 'Rejecting…' : 'Reject Quote'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.outlineButton, busy && styles.buttonDisabled]} onPress={onNegotiate} disabled={busy} accessibilityRole="button">
          <Text style={styles.outlineLabel}>{busyAction === 'propose' ? 'Sending…' : 'Request Changes'}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.outlineButton, busy && styles.buttonDisabled]} onPress={onContactMechanic} disabled={busy} accessibilityRole="button">
          <Text style={styles.outlineLabel}>Contact Mechanic{hasMessages ? ' (New)' : ''}</Text>
        </TouchableOpacity>
      </View>
      {quote.status === 'REJECTED' ? (
        <Text style={styles.rejected}>The garage rejected this quote. You can still request a change or cancel the request.</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#FED7AA', borderRadius: 16, padding: 16, gap: 8 },
  title: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  items: { backgroundColor: '#F8FAFC', borderRadius: 12, padding: 12, gap: 6 },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  itemDesc: { fontSize: 13, color: '#334155', flex: 1 },
  itemPrice: { fontSize: 13, fontWeight: '600', color: '#0F172A' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totalLabel: { fontSize: 13, color: '#64748B' },
  totalValue: { fontSize: 13, fontWeight: '600', color: '#0F172A' },
  grandTotalLabel: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  grandTotalValue: { fontSize: 15, fontWeight: '800', color: '#E64A19' },
  actions: { gap: 8, marginTop: 4 },
  approveButton: { backgroundColor: '#FF5722', borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  approveLabel: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  outlineButton: { borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, paddingVertical: 11, alignItems: 'center' },
  outlineLabel: { color: '#0F172A', fontSize: 14, fontWeight: '700' },
  rejectButton: { borderColor: '#FECACA' },
  rejectLabel: { color: '#DC2626' },
  buttonDisabled: { opacity: 0.55 },
  rejected: { color: '#DC2626', fontSize: 12, marginTop: 4 },
});
