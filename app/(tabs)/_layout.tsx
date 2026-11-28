import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

function TabIcon({ icon, color, size }: { icon: keyof typeof Ionicons.glyphMap; color: any; size: number }) {
  return <Ionicons name={icon} color={color} size={size} />;
}

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: '#2563EB',
        tabBarInactiveTintColor: '#6B7280',
        tabBarStyle: { height: 64, paddingBottom: 8 },
        headerShown: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Explore', tabBarIcon: ({ color }) => <TabIcon icon="map" color={color} size={26} /> }}
      />
      <Tabs.Screen
        name="bookings"
        options={{ title: 'Bookings', tabBarIcon: ({ color }) => <TabIcon icon="list" color={color} size={26} /> }}
      />
      <Tabs.Screen
        name="vehicles"
        options={{ title: 'Vehicles', tabBarIcon: ({ color }) => <TabIcon icon="car" color={color} size={26} /> }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: 'Profile', tabBarIcon: ({ color }) => <TabIcon icon="person" color={color} size={26} /> }}
      />
    </Tabs>
  );
}
