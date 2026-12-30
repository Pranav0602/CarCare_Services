import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radius } from '@/theme';
import { Button } from './Button';

export function ConfirmReasonModal({ visible, title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', requireReason = true, danger, loading, onCancel, onConfirm }: {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  requireReason?: boolean;
  danger?: boolean;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');
  const canConfirm = !requireReason || reason.trim().length > 0;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={onCancel}>
        <Pressable style={styles.card} onPress={() => undefined}>
          <Text style={styles.title}>{title}</Text>
          {message ? <Text style={styles.message}>{message}</Text> : null}
          {requireReason ? (
            <TextInput style={styles.input} placeholder="Reason (required)" placeholderTextColor={colors.textMuted} value={reason} onChangeText={setReason} multiline accessibilityLabel="Reason" />
          ) : null}
          <View style={styles.row}>
            <View style={styles.flex}><Button title={cancelLabel} variant="outline" onPress={() => { setReason(''); onCancel(); }} /></View>
            <View style={styles.flex}>
              <Button title={confirmLabel} variant={danger ? 'danger' : 'primary'} loading={loading} disabled={!canConfirm} onPress={() => { onConfirm(reason.trim()); setReason(''); }} />
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'center', padding: 20 },
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: 20, gap: 12 },
  title: { fontSize: 18, fontWeight: '800', color: colors.textPrimary },
  message: { fontSize: 14, color: colors.textSecondary, lineHeight: 20 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, fontSize: 14, color: colors.textPrimary, backgroundColor: colors.inputBackground, minHeight: 70, textAlignVertical: 'top' },
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
});
