import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme';

function TabIcon({ icon, color, size, focused }: { icon: keyof typeof Ionicons.glyphMap; color: any; size: number; focused?: boolean }) {
  return <Ionicons name={icon} color={color} size={focused ? size : size - 2} />;
}

export default function AdminTabLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.navy,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarShowLabel: true,
        tabBarLabelStyle: { fontSize: 10, fontWeight: '700', marginTop: 2 },
        tabBarStyle: { height: 68, paddingBottom: 10, paddingTop: 6, backgroundColor: 'rgba(255,255,255,0.97)', borderTopColor: colors.borderLight, borderTopWidth: 1 },
        headerShown: false,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Overview', tabBarIcon: ({ color, focused }) => <TabIcon icon={focused ? 'grid' : 'grid-outline'} color={color} size={24} focused={focused} /> }} />
      <Tabs.Screen name="garages" options={{ title: 'Garages', tabBarIcon: ({ color, focused }) => <TabIcon icon={focused ? 'business' : 'business-outline'} color={color} size={24} focused={focused} /> }} />
      <Tabs.Screen name="bookings" options={{ title: 'Bookings', tabBarIcon: ({ color, focused }) => <TabIcon icon={focused ? 'calendar' : 'calendar-outline'} color={color} size={24} focused={focused} /> }} />
      <Tabs.Screen name="users" options={{ title: 'Users', tabBarIcon: ({ color, focused }) => <TabIcon icon={focused ? 'people' : 'people-outline'} color={color} size={24} focused={focused} /> }} />
      <Tabs.Screen name="more" options={{ title: 'More', tabBarIcon: ({ color, focused }) => <TabIcon icon={focused ? 'ellipsis-horizontal-circle' : 'ellipsis-horizontal-circle-outline'} color={color} size={24} focused={focused} /> }} />
    </Tabs>
  );
}
