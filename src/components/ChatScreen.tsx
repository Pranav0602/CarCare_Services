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
}

export function ChatScreen({ requestId, garageName, onBack }: ChatScreenProps) {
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
        <Text style={styles.sender}>{mine ? 'You' : garageName ?? item.senderRole}</Text>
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
      <View style={styles.inputRow}>
        <TextInput style={styles.input} placeholder="Type a message…" value={input} onChangeText={setInput} multiline />
        <TouchableOpacity style={styles.sendButton} onPress={send} disabled={sending || !input.trim()}>
          <Text style={styles.sendText}>{sending ? '…' : 'Send'}</Text>
        </TouchableOpacity>
      </View>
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
  container: { flex: 1 },
  back: { paddingVertical: 8, alignItems: 'flex-start' },
  backText: { color: '#2563EB', fontSize: 14 },
  list: { padding: 16, gap: 8 },
  bubbleWrap: { alignSelf: 'flex-start', maxWidth: '85%', backgroundColor: '#F3F4F6', borderRadius: 12, padding: 10, gap: 4 },
  bubbleWrapMine: { alignSelf: 'flex-end', backgroundColor: '#EFF6FF', borderRadius: 12, padding: 10, gap: 4 },
  bubble: { fontSize: 14, color: '#111827' },
  bubbleMine: { textAlign: 'right', color: '#111827' },
  bubbleOther: { textAlign: 'left' },
  bubbleHint: { fontSize: 11, color: '#6B7280' },
  bubbleTime: { fontSize: 10, color: '#9CA3AF' },
  sender: { fontSize: 10, color: '#2563EB' },
  inputRow: { flexDirection: 'row', gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: '#E5E7EB', alignItems: 'flex-end' },
  input: { flex: 1, borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  sendButton: { backgroundColor: '#2563EB', borderRadius: 10, paddingHorizontal: 16, paddingVertical: 10 },
  sendText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  quoteBox: { position: 'absolute', top: 4, right: 12 },
  quoteTitle: { fontSize: 12, color: '#374151' },
  quoteTotal: { fontSize: 12, color: '#111827', fontWeight: '600' },
});
