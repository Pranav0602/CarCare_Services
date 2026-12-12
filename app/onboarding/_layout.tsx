import { Stack } from 'expo-router';

const STEPS = ['name', 'vehicle', 'address'] as const;

export default function OnboardingLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="name" />
      <Stack.Screen name="vehicle" />
      <Stack.Screen name="address" />
    </Stack>
  );
}

export { STEPS };
