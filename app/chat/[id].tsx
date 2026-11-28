import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';

import { ChatScreen } from '@/components/ChatScreen';
import { useServiceRequest } from '@/hooks/queries';

export default function ChatDetail() {
  const params = useLocalSearchParams<{ id?: string }>();
  const requestId = typeof params.id === 'string' ? params.id : '';
  const { data: request } = useServiceRequest(requestId);

  useEffect(() => {
    if (!requestId) router.replace('/(tabs)');
  }, [requestId]);

  return (
    <View style={{ flex: 1 }}>
      <ChatScreen requestId={requestId} garageName={request?.garageName} onBack={() => router.back()} />
    </View>
  );
}
