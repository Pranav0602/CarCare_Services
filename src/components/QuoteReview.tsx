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
}

export function QuoteReview({ quote, request, onApprove, onReject, onNegotiate, onContactMechanic, hasMessages }: QuoteReviewProps) {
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
        <TouchableOpacity style={styles.approveButton} onPress={onApprove}>
          <Text style={styles.approveLabel}>Approve Quote</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.outlineButton} onPress={onNegotiate}>
          <Text style={styles.outlineLabel}>Request Changes</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.outlineButton} onPress={onContactMechanic}>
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
  container: { backgroundColor: '#F5F3FF', borderRadius: 14, padding: 16, gap: 8 },
  title: { fontSize: 15, fontWeight: '700', color: '#111827' },
  items: { gap: 6 },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  itemDesc: { fontSize: 13, color: '#374151', flex: 1 },
  itemPrice: { fontSize: 13, color: '#111827' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totalLabel: { fontSize: 13, color: '#6B7280' },
  totalValue: { fontSize: 13, color: '#111827' },
  grandTotalLabel: { fontSize: 14, fontWeight: '700', color: '#111827' },
  grandTotalValue: { fontSize: 14, fontWeight: '700', color: '#111827' },
  actions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  approveButton: { backgroundColor: '#047857', borderRadius: 10, paddingVertical: 11, alignItems: 'center', flex: 1 },
  approveLabel: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  outlineButton: { borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, paddingVertical: 11, alignItems: 'center', flex: 1 },
  outlineLabel: { color: '#374151', fontSize: 14, fontWeight: '600' },
  rejected: { color: '#DC2626', fontSize: 12, marginTop: 4 },
});
