// eslint-disable-next-line import/no-unresolved
import './global.css';
import { Stack } from 'expo-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { useAuthStore } from '@/store/auth.store';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 2, refetchOnWindowFocus: true },
  },
});

async function registerPushToken() {
  try {
    const { requestPermissionsAsync, getPermissionsAsync, getExpoPushTokenAsync } = await import('expo-notifications');
    const userId = useAuthStore.getState().userId;
    if (!userId) return;
    const permission = await getPermissionsAsync();
    if (permission?.status !== 'granted') {
      await requestPermissionsAsync();
    }
    const token = await getExpoPushTokenAsync();
    if (!token) return;
    const { customersApi } = await import('@/api/endpoints');
    await customersApi.registerDevice(token.data);
  } catch {
    // Push registration is best-effort in v1.
  }
}

export default function RootLayout() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const hydrate = useAuthStore((s) => s.hydrate);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (isAuthenticated) void registerPushToken();
  }, [isAuthenticated]);

  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar style="auto" />
      <Stack>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="request/new" options={{ headerShown: false, title: 'New Request' }} />
        <Stack.Screen name="booking/[id]" options={{ headerShown: false, title: 'Service Status', presentation: 'modal' }} />
        <Stack.Screen name="chat/[id]" options={{ headerShown: false, title: 'Chat' }} />
      </Stack>
    </QueryClientProvider>
  );
}
