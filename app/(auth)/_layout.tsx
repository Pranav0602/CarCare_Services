import { Stack } from 'expo-router';

export default function AuthLayout() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="sign-in" options={{ headerShown: false, title: 'Sign In' }} />
      <Stack.Screen name="verify-otp" options={{ headerShown: false, title: 'Verify Code' }} />
      <Stack.Screen name="admin-sign-in" options={{ headerShown: false, title: 'Admin Sign In' }} />
      <Stack.Screen name="change-password" options={{ headerShown: false, title: 'Change Password' }} />
    </Stack>
  );
}
