import { StyleSheet, Text, TextInput, TouchableOpacity, View, FlatList } from 'react-native';
import { useMessages, useQuotes } from '@/hooks/queries';
import { useAuthStore } from '@/store/auth.store';
import { formatDateTime } from '@/utils/formatters';
import type { ServiceMessage } from '@/types';
import { useState } from 'react';

interface ChatScreenProps {
  requestId: string;
  garageId?: string;
  garageName?: string;
  onBack?: () => void;
  readOnly?: boolean;
}

function roleLabel(role?: string): string {
  if (role === 'GARAGE_OWNER') return 'Garage';
  if (role === 'ADMIN') return 'Admin';
  return 'Customer';
}

export function ChatScreen({ requestId, garageName, onBack, readOnly }: ChatScreenProps) {
  const userId = useAuthStore((s) => s.userId);
  const { data: messages, refetch } = useMessages(requestId);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const { data: quotes } = useQuotes(requestId);
  void quotes;

  const send = async () => {
    const content = input.trim();
    if (!content || sending) return;
    setSending(true);
    try {
      const { serviceRequestsApi } = await import('@/api/endpoints');
      await serviceRequestsApi.postMessage(requestId, { content });
      setInput('');
      await refetch();
    } catch {
      setInput(content);
    } finally {
      setSending(false);
    }
  };

  const renderItem = ({ item }: { item: ServiceMessage }) => {
    const mine = item.senderId === userId;
    return (
      <View style={[styles.bubbleWrap, mine && styles.bubbleWrapMine]}>
        <Text style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleOther]}>{item.content}</Text>
        {item.mediaUrls?.length ? <Text style={styles.bubbleHint}>📷 {item.mediaUrls.length} photo(s)</Text> : null}
          <Text style={styles.bubbleTime}>{formatDateTime(item.createdAt)}</Text>
        <Text style={styles.sender}>{mine ? `You · ${roleLabel(item.senderRole)}` : `${item.senderRole === 'GARAGE_OWNER' ? (garageName ?? 'Garage') : roleLabel(item.senderRole)}`}</Text>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {onBack ? (
        <TouchableOpacity style={styles.back} onPress={onBack}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
      ) : null}
      <FlatList
        data={messages ?? []}
        renderItem={renderItem}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
      />
      {readOnly ? <Text style={styles.readOnly}>Read-only — admin oversight view</Text> : (
        <View style={styles.inputRow}>
          <TextInput style={styles.input} placeholder="Type a message…" value={input} onChangeText={setInput} multiline />
          <TouchableOpacity style={styles.sendButton} onPress={send} disabled={sending || !input.trim()}>
            <Text style={styles.sendText}>{sending ? '…' : 'Send'}</Text>
          </TouchableOpacity>
        </View>
      )}
      {/* Example quote display when present */}
      {quotes?.length ? (
        <View style={styles.quoteBox}>
          <Text style={styles.quoteTitle}>Quote from {garageName ?? 'Garage'}</Text>
          <Text style={styles.quoteTotal}>Total: {quotes[0]?.total ?? '—'}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  back: { paddingVertical: 8, paddingHorizontal: 16, alignItems: 'flex-start' },
  backText: { color: '#E64A19', fontSize: 14, fontWeight: '700' },
  list: { padding: 16, gap: 8 },
  bubbleWrap: { alignSelf: 'flex-start', maxWidth: '85%', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#F1F5F9', borderRadius: 16, padding: 12, gap: 4 },
  bubbleWrapMine: { alignSelf: 'flex-end', backgroundColor: '#FFF3EE', borderColor: '#FED7AA' },
  bubble: { fontSize: 14, color: '#0F172A' },
  bubbleMine: { textAlign: 'right', color: '#0F172A' },
  bubbleOther: { textAlign: 'left' },
  bubbleHint: { fontSize: 11, color: '#64748B' },
  bubbleTime: { fontSize: 10, color: '#94A3B8' },
  sender: { fontSize: 10, fontWeight: '700', color: '#E64A19' },
  inputRow: { flexDirection: 'row', gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: '#F1F5F9', backgroundColor: '#FFFFFF', alignItems: 'flex-end' },
  input: { flex: 1, borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 11, fontSize: 14, backgroundColor: '#F8FAFC', color: '#0F172A' },
  sendButton: { backgroundColor: '#FF5722', borderRadius: 16, paddingHorizontal: 18, paddingVertical: 11 },
  sendText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  readOnly: { padding: 14, textAlign: 'center', fontSize: 12, color: '#64748B', backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  quoteBox: { position: 'absolute', top: 4, right: 12 },
  quoteTitle: { fontSize: 12, color: '#334155' },
  quoteTotal: { fontSize: 12, color: '#0F172A', fontWeight: '700' },
});
