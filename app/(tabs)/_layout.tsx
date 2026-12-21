import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme';

function TabIcon({ icon, color, size, focused }: { icon: keyof typeof Ionicons.glyphMap; color: any; size: number; focused?: boolean }) {
  return <Ionicons name={icon} color={color} size={focused ? size : size - 2} />;
}

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.brandOrange,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarShowLabel: true,
        tabBarLabelStyle: { fontSize: 10, fontWeight: '700', marginTop: 2 },
        tabBarStyle: {
          height: 68,
          paddingBottom: 10,
          paddingTop: 6,
          backgroundColor: 'rgba(255,255,255,0.97)',
          borderTopColor: colors.borderLight,
          borderTopWidth: 1,
        },
        headerShown: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, focused }) => <TabIcon icon={focused ? 'home' : 'home-outline'} color={color} size={24} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="bookings"
        options={{
          title: 'Bookings',
          tabBarIcon: ({ color, focused }) => <TabIcon icon={focused ? 'calendar' : 'calendar-outline'} color={color} size={24} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="vehicles"
        options={{
          title: 'Vehicles',
          tabBarIcon: ({ color, focused }) => <TabIcon icon={focused ? 'car' : 'car-outline'} color={color} size={24} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, focused }) => <TabIcon icon={focused ? 'person' : 'person-outline'} color={color} size={24} focused={focused} />,
        }}
      />
    </Tabs>
  );
}
