import '../global.css';
import { Stack } from 'expo-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { useAuthStore } from '@/store/auth.store';
import { StartupScreen } from '@/components/StartupScreen';
import { queryClient } from '@/query-client';
import { useSocket } from '@/hooks/useSocket';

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
    const { notificationsApi } = await import('@/api/endpoints');
    await notificationsApi.registerDevice(token.data);
  } catch {
    // Push registration is best-effort.
  }
}

function SocketBridge() {
  useSocket();
  return null;
}

export default function RootLayout() {
  const hydrated = useAuthStore((s) => s.hydrated);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const role = useAuthStore((s) => s.role);
  const mustChangePassword = useAuthStore((s) => s.mustChangePassword);
  const hydrate = useAuthStore((s) => s.hydrate);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (isAuthenticated) void registerPushToken();
  }, [isAuthenticated]);

  if (!hydrated) {
    return <StartupScreen label="Starting CarCare…" />;
  }

  const isCustomer = isAuthenticated && (role === 'CUSTOMER' || role === null);
  const isGarage = isAuthenticated && role === 'GARAGE_OWNER';
  const isAdmin = isAuthenticated && role === 'ADMIN';
  const authArea = !isAuthenticated || mustChangePassword;

  return (
    <QueryClientProvider client={queryClient}>
      <SocketBridge />
      <StatusBar style="auto" />
      <Stack>
        {/* Root resolver is always registered: it redirects by auth/role state. */}
        <Stack.Screen name="index" options={{ headerShown: false }} />

        <Stack.Protected guard={isCustomer && !mustChangePassword} redirectTo="/(auth)/sign-in">
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="onboarding" options={{ headerShown: false }} />
          <Stack.Screen name="request/new" options={{ headerShown: false, title: 'New Request' }} />
          <Stack.Screen name="request/review" options={{ headerShown: false, title: 'Review' }} />
          <Stack.Screen name="request/add-vehicle" options={{ headerShown: false, title: 'Add Vehicle' }} />
          <Stack.Screen name="addresses" options={{ title: 'Saved Addresses' }} />
          <Stack.Screen name="booking/[id]" options={{ headerShown: false, title: 'Service Status', presentation: 'modal' }} />
        </Stack.Protected>

        <Stack.Protected guard={isGarage && !mustChangePassword} redirectTo="/(auth)/sign-in">
          <Stack.Screen name="(garage)" options={{ headerShown: false }} />
          <Stack.Screen name="garage/setup" options={{ headerShown: false, title: 'Garage Setup' }} />
          <Stack.Screen name="garage/pending-approval" options={{ headerShown: false, title: 'Pending Approval' }} />
          <Stack.Screen name="garage/job/[id]" options={{ headerShown: false, title: 'Job' }} />
          <Stack.Screen name="garage/quote/[id]" options={{ headerShown: false, title: 'Quote Builder' }} />
          <Stack.Screen name="garage/service-editor" options={{ headerShown: false, title: 'Service Editor' }} />
        </Stack.Protected>

        <Stack.Protected guard={isAdmin && !mustChangePassword} redirectTo="/(auth)/sign-in">
          <Stack.Screen name="(admin)" options={{ headerShown: false }} />
          <Stack.Screen name="admin/garage/[id]" options={{ headerShown: false, title: 'Garage' }} />
          <Stack.Screen name="admin/request/[id]" options={{ headerShown: false, title: 'Booking' }} />
          <Stack.Screen name="admin/user/[id]" options={{ headerShown: false, title: 'User' }} />
          <Stack.Screen name="admin/catalog-editor" options={{ headerShown: false, title: 'Catalog' }} />
          <Stack.Screen name="admin/audit-logs" options={{ title: 'Audit Logs' }} />
          <Stack.Screen name="admin/reviews" options={{ headerShown: false, title: 'Reviews' }} />
          <Stack.Screen name="admin/settings" options={{ headerShown: false, title: 'Settings' }} />
        </Stack.Protected>

        {/* Shared by all roles; the backend enforces chat participation/ownership. */}
        <Stack.Protected guard={isAuthenticated && !mustChangePassword} redirectTo="/(auth)/sign-in">
          <Stack.Screen name="chat/[id]" options={{ headerShown: false, title: 'Chat' }} />
        </Stack.Protected>

        <Stack.Protected guard={authArea} redirectTo={isAdmin ? '/(admin)' : isGarage ? '/(garage)' : '/(tabs)'}>
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
    </QueryClientProvider>
  );
}
